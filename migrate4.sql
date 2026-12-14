-- migrate4.sql: 그림(벡터) 메시지 (migrate3.sql 다음에 Supabase SQL Editor에서 실행)
-- 여러 번 실행해도 안전하도록 작성했어요.
--
-- 그림은 이미지 파일이 아니라 붓 획의 좌표 목록으로 messages.drawing(jsonb)에 저장합니다.
--   { "v":1, "w":400, "h":300,
--     "strokes":[ { "c":"#222222", "s":4, "p":[x,y, x,y, ...] }, ... ] }
-- 위치(x,y), 크기(w), 기울기(rot), 삭제, 작성 속도 제한은 글 메시지와 똑같이 적용돼요.

------------------------------------------------------------------
-- 1) 테이블: 메시지 종류와 그림 데이터
------------------------------------------------------------------
alter table messages
  add column if not exists kind text not null default 'text',
  add column if not exists drawing jsonb;

-- 그림 메시지는 글 내용이 비어 있으므로, 예전 "내용 1~500자" 조건을 종류별 조건으로 바꿉니다.
do $$ declare r record; begin
  for r in select conname from pg_constraint
           where conrelid='public.messages'::regclass and contype='c'
             and pg_get_constraintdef(oid) ilike '%char_length(content)%'
  loop execute format('alter table messages drop constraint %I', r.conname); end loop;
end $$;
alter table messages drop constraint if exists messages_kind_check;
alter table messages add constraint messages_kind_check check (
  (kind='text' and char_length(content) between 1 and 500 and drawing is null) or
  (kind='drawing' and content='' and drawing is not null and octet_length(drawing::text) <= 100*1024));

------------------------------------------------------------------
-- 2) 작성 속도 제한을 글과 그림이 함께 쓰도록 분리
------------------------------------------------------------------
-- migrate3.sql의 한도와 같아요: 같은 IP 1분 10개·1시간 100개, 한 대상 1시간 300개·누적 5000개.
-- 통과하면 기록에 남길 IP 해시를 돌려줍니다.
create or replace function message_guard(p_target uuid) returns text
language plpgsql security definer set search_path=public as $$
declare
  v_ip text;
  v_hash text;
begin
  if not exists(select 1 from targets where id=p_target) then
    raise exception '대상을 찾을 수 없어요.';
  end if;
  v_ip := split_part(coalesce(nullif(current_setting('request.headers', true),'')::json->>'x-forwarded-for',
                              nullif(current_setting('request.headers', true),'')::json->>'cf-connecting-ip', 'unknown'), ',', 1);
  v_hash := md5(trim(v_ip) || ':' || current_date::text);
  delete from message_rate where created_at < now() - interval '1 hour';
  if (select count(*) from message_rate where ip_hash=v_hash and created_at > now() - interval '1 minute') >= 10 then
    raise exception '너무 빨리 쓰고 있어요. 잠시 후 다시 시도해 주세요.';
  end if;
  if (select count(*) from message_rate where ip_hash=v_hash) >= 100 then
    raise exception '한 시간에 쓸 수 있는 메시지 수를 넘었어요. 나중에 다시 시도해 주세요.';
  end if;
  if (select count(*) from message_rate where target_id=p_target) >= 300 then
    raise exception '지금 이 종이에 메시지가 너무 많이 들어오고 있어요. 잠시 후 다시 시도해 주세요.';
  end if;
  if (select count(*) from messages where target_id=p_target) >= 5000 then
    raise exception '이 종이는 가득 찼어요.';
  end if;
  return v_hash;
end $$;
-- 내부용: 방문자가 직접 부르지 못하게 막음
revoke execute on function message_guard(uuid) from public, anon, authenticated;

-- 글 메시지: 동작은 migrate3.sql과 같고 검사만 message_guard로 옮겼어요.
create or replace function add_paper_message(p_target uuid, p_content text, p_x real, p_y real, p_w real, p_fs real, p_rot real, p_color text, p_font text) returns void
language plpgsql security definer set search_path=public as $$
declare v_hash text;
begin
  if char_length(trim(coalesce(p_content,'')))=0 then
    raise exception '내용을 입력하세요.';
  end if;
  v_hash := message_guard(p_target);
  insert into messages(target_id,kind,content,x,y,w,fs,rot,color,font)
  values(p_target, 'text', left(trim(p_content),500),
    least(greatest(p_x,0),95), least(greatest(p_y,0),95), least(greatest(p_w,10),100),
    least(greatest(p_fs,2),14), least(greatest(p_rot,-20),20),
    case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#222222' end,
    case when p_font in ('sans','pen','gaegu') then p_font else 'sans' end);
  insert into message_rate(ip_hash,target_id) values(v_hash,p_target);
end $$;
grant execute on function add_paper_message(uuid,text,real,real,real,real,real,text,text) to anon, authenticated;

------------------------------------------------------------------
-- 3) 그림 메시지 저장
------------------------------------------------------------------
-- 한도 (추정값, 숫자만 바꿔 다시 실행하면 돼요)
--   전체 100KB, 획 1000개, 점 15000개(전체), 획 하나에 점 5000개
--   그림판 크기 w,h 10~2000, 굵기 0.5~80, 좌표 -100~(크기+100)
--   색은 #RRGGBB만
-- 검사를 통과하면 알려진 키만 골라 다시 만들어 저장하므로 다른 값이 끼어들 수 없어요.
create or replace function add_paper_drawing(p_target uuid, p_drawing jsonb, p_x real, p_y real, p_w real, p_rot real) returns void
language plpgsql security definer set search_path=public as $$
declare
  v_hash text;
  v_w numeric; v_h numeric;
  v_s jsonb; v_p jsonb;
  v_strokes jsonb := '[]'::jsonb;
  v_points int := 0;
  v_n int;
  v_bad boolean;
begin
  if p_drawing is null or jsonb_typeof(p_drawing)<>'object' or octet_length(p_drawing::text) > 100*1024 then
    raise exception '그림이 너무 커요. (최대 100KB)';
  end if;
  if jsonb_typeof(p_drawing->'w')<>'number' or jsonb_typeof(p_drawing->'h')<>'number'
     or jsonb_typeof(p_drawing->'strokes')<>'array' then
    raise exception '그림 형식이 올바르지 않아요.';
  end if;
  v_w := (p_drawing->>'w')::numeric; v_h := (p_drawing->>'h')::numeric;
  if v_w not between 10 and 2000 or v_h not between 10 and 2000 then
    raise exception '그림 형식이 올바르지 않아요.';
  end if;
  v_n := jsonb_array_length(p_drawing->'strokes');
  if v_n = 0 then raise exception '그림을 그려 주세요.'; end if;
  if v_n > 1000 then raise exception '획이 너무 많아요. (최대 1000개)'; end if;

  for v_s in select * from jsonb_array_elements(p_drawing->'strokes') loop
    v_p := v_s->'p';
    if jsonb_typeof(v_s)<>'object'
       or coalesce(v_s->>'c','') !~ '^#[0-9a-fA-F]{6}$'
       or jsonb_typeof(v_s->'s')<>'number' or (v_s->>'s')::numeric not between 0.5 and 80
       or jsonb_typeof(v_p)<>'array' then
      raise exception '그림 형식이 올바르지 않아요.';
    end if;
    v_n := jsonb_array_length(v_p);
    if v_n < 2 or v_n % 2 <> 0 or v_n > 10000 then
      raise exception '그림 형식이 올바르지 않아요.';
    end if;
    -- 좌표는 모두 숫자이고 그림판 근처 범위 안이어야 함 (짝수 번째 x, 홀수 번째 y)
    select bool_or(jsonb_typeof(e)<>'number'
             or (e #>> '{}')::numeric not between -100 and (case when i % 2 = 1 then v_w else v_h end) + 100)
      into v_bad
      from jsonb_array_elements(v_p) with ordinality as a(e,i);
    if v_bad then raise exception '그림 형식이 올바르지 않아요.'; end if;
    v_points := v_points + v_n/2;
    if v_points > 15000 then raise exception '그림이 너무 복잡해요. (점 최대 15000개)'; end if;
    v_strokes := v_strokes || jsonb_build_array(jsonb_build_object('c', v_s->'c', 's', v_s->'s', 'p', v_p));
  end loop;

  v_hash := message_guard(p_target);
  insert into messages(target_id,kind,content,drawing,x,y,w,rot)
  values(p_target, 'drawing', '',
    jsonb_build_object('v',1,'w',v_w,'h',v_h,'strokes',v_strokes),
    least(greatest(p_x,0),95), least(greatest(p_y,0),95), least(greatest(p_w,10),100),
    least(greatest(p_rot,-20),20));
  insert into message_rate(ip_hash,target_id) values(v_hash,p_target);
end $$;
grant execute on function add_paper_drawing(uuid,jsonb,real,real,real,real) to anon, authenticated;

------------------------------------------------------------------
-- 4) 조회
------------------------------------------------------------------
-- 그룹 페이지는 그림 데이터 없이 종류(kind)만 받아요. 대상이 많을 때 그림까지 다 내려받지 않도록.
create or replace function get_board(p_slug text) returns jsonb
language sql security definer set search_path=public as $$
 select jsonb_build_object(
  'group', to_jsonb(g) - 'owner_id',
  'is_owner', g.owner_id = auth.uid(),
  'targets', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'photo_url',t.photo_url,
     'messages', coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'content',m.content,'color',m.color,'created_at',m.created_at,
        'x',m.x,'y',m.y,'w',m.w,'fs',m.fs,'rot',m.rot,'font',m.font) order by m.created_at) from messages m where m.target_id=t.id),'[]'::jsonb)
   ) order by t.created_at) from targets t where t.group_id=g.id),'[]'::jsonb))
 from groups g where g.slug=p_slug $$;

-- 종이 한 장의 그림들: { "<메시지 id>": {그림}, ... }
-- 링크 전용 그룹은 slug를 알아야 볼 수 있으므로 get_board와 같게 slug도 받아요.
create or replace function get_drawings(p_slug text, p_target uuid) returns jsonb
language sql security definer set search_path=public as $$
 select coalesce(jsonb_object_agg(m.id, m.drawing), '{}'::jsonb)
 from messages m join targets t on t.id=m.target_id join groups g on g.id=t.group_id
 where g.slug=p_slug and t.id=p_target and m.kind='drawing' $$;
grant execute on function get_board(text), get_drawings(text,uuid) to anon, authenticated;
