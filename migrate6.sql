-- 종이 크기: A4 비율 그대로 키움. 0=A4, 1=A3, 2=A2, 3=A1, 4=A0, 5=2A0, 6=4A0, 7=A4 128장 넓이, 8=A4 256장 넓이
-- (한 단계마다 넓이 2배). migrate5.sql 다음에 Supabase SQL Editor에서 실행
alter table targets add column if not exists paper_size smallint not null default 0
  check (paper_size between 0 and 8);

-- get_board에 paper_size 추가 (나머지는 migrate5와 같음)
create or replace function get_board(p_slug text) returns jsonb
language sql security definer set search_path=public as $$
 select jsonb_build_object(
  'group', to_jsonb(g) - 'owner_id',
  'is_owner', g.owner_id = auth.uid(),
  'targets', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'photo_url',t.photo_url,'team',t.team,'paper_size',t.paper_size,
     'messages', coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'content',m.content,'color',m.color,'created_at',m.created_at,
        'x',m.x,'y',m.y,'w',m.w,'fs',m.fs,'rot',m.rot,'font',m.font) order by m.created_at) from messages m where m.target_id=t.id),'[]'::jsonb)
   ) order by t.created_at) from targets t where t.group_id=g.id),'[]'::jsonb))
 from groups g where g.slug=p_slug $$;
grant execute on function get_board(text) to anon, authenticated;

-- 큰 종이에서는 글자·그림이 종이 대비 작아지므로 최소값을 낮춤
--   글: 너비 10% -> 1%, 글자 크기 2 -> 0.1   그림: 너비 1%~, 그림판 최대 10000, 굵기 최대 400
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
    least(greatest(p_x,0),95), least(greatest(p_y,0),95), least(greatest(p_w,1),100),
    least(greatest(p_fs,0.1),14), least(greatest(p_rot,-180),180),
    case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#222222' end,
    case when p_font in ('sans','pen','gaegu') then p_font else 'sans' end);
  insert into message_rate(ip_hash,target_id) values(v_hash,p_target);
end $$;
grant execute on function add_paper_message(uuid,text,real,real,real,real,real,text,text) to anon, authenticated;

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
  if v_w not between 10 and 10000 or v_h not between 10 and 10000 then
    raise exception '그림 형식이 올바르지 않아요.';
  end if;
  v_n := jsonb_array_length(p_drawing->'strokes');
  if v_n = 0 then raise exception '그림을 그려 주세요.'; end if;
  if v_n > 1000 then raise exception '획이 너무 많아요. (최대 1000개)'; end if;

  for v_s in select * from jsonb_array_elements(p_drawing->'strokes') loop
    v_p := v_s->'p';
    if jsonb_typeof(v_s)<>'object'
       or coalesce(v_s->>'c','') !~ '^#[0-9a-fA-F]{6}$'
       or jsonb_typeof(v_s->'s')<>'number' or (v_s->>'s')::numeric not between 0.5 and 400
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
    least(greatest(p_x,0),95), least(greatest(p_y,0),95), least(greatest(p_w,1),100),
    least(greatest(p_rot,-180),180));
  insert into message_rate(ip_hash,target_id) values(v_hash,p_target);
end $$;
grant execute on function add_paper_drawing(uuid,jsonb,real,real,real,real) to anon, authenticated;

-- 종이 크기 바꾸기 (관리자만). 이미 쓴 메시지는 실제 크기 그대로, 종이 가운데를 기준으로 자리를 다시 계산
-- 줄일 때 메시지가 종이 밖으로 나가면 바꾸지 않아요.
create or replace function set_paper_size(p_target uuid, p_size int) returns void
language plpgsql security definer set search_path=public as $$
declare v_old int; r real; v_bad boolean;
begin
  select t.paper_size into v_old from targets t join groups g on g.id=t.group_id
   where t.id=p_target and g.owner_id=auth.uid();
  if v_old is null then raise exception '권한이 없어요.'; end if;
  if p_size is null or p_size not between 0 and 8 then raise exception '종이 크기가 올바르지 않아요.'; end if;
  if p_size = v_old then return; end if;
  r := power(sqrt(2), v_old - p_size);   -- 예전 한 변 / 새 한 변
  select bool_or(50+(x-50)*r < 0 or 50+(x-50)*r > 95 or 50+(y-50)*r < 0 or 50+(y-50)*r > 99.9 or w*r < 1 or fs*r < 0.1)
    into v_bad from messages where target_id=p_target;
  if v_bad then raise exception '이미 쓴 메시지가 종이 밖으로 나가서 이 크기로는 줄일 수 없어요.'; end if;
  update messages set x=50+(x-50)*r, y=50+(y-50)*r, w=w*r, fs=fs*r where target_id=p_target;
  update targets set paper_size=p_size where id=p_target;
end $$;
revoke execute on function set_paper_size(uuid,int) from public, anon;
grant execute on function set_paper_size(uuid,int) to authenticated;
