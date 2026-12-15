-- 종이 크기: 대상마다 A4 몇 장을 아래로 이어 붙인 종이인지 (1~200장, 기본 1장)
-- migrate5.sql 다음에 Supabase SQL Editor에서 실행
alter table targets add column if not exists pages int not null default 1
  check (pages between 1 and 200);

-- get_board에 pages 추가 (나머지는 migrate5와 같음)
create or replace function get_board(p_slug text) returns jsonb
language sql security definer set search_path=public as $$
 select jsonb_build_object(
  'group', to_jsonb(g) - 'owner_id',
  'is_owner', g.owner_id = auth.uid(),
  'targets', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'photo_url',t.photo_url,'team',t.team,'pages',t.pages,
     'messages', coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'content',m.content,'color',m.color,'created_at',m.created_at,
        'x',m.x,'y',m.y,'w',m.w,'fs',m.fs,'rot',m.rot,'font',m.font) order by m.created_at) from messages m where m.target_id=t.id),'[]'::jsonb)
   ) order by t.created_at) from targets t where t.group_id=g.id),'[]'::jsonb))
 from groups g where g.slug=p_slug $$;
grant execute on function get_board(text) to anon, authenticated;

-- 위치(y)는 종이 전체 높이의 %라서, 긴 종이의 마지막 장까지 쓸 수 있게 95% 제한을 99.9%로 (나머지는 그대로)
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
    least(greatest(p_x,0),95), least(greatest(p_y,0),99.9), least(greatest(p_w,10),100),
    least(greatest(p_fs,2),14), least(greatest(p_rot,-180),180),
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
    least(greatest(p_x,0),95), least(greatest(p_y,0),99.9), least(greatest(p_w,10),100),
    least(greatest(p_rot,-180),180));
  insert into message_rate(ip_hash,target_id) values(v_hash,p_target);
end $$;
grant execute on function add_paper_drawing(uuid,jsonb,real,real,real,real) to anon, authenticated;

-- 종이 장수 바꾸기 (관리자만). 위치(y)는 전체 높이의 %라서, 장수를 바꿀 때 이미 쓴 메시지가 제자리에 있도록 y를 다시 계산해요.
-- 이미 쓴 메시지가 있는 곳보다 짧게는 줄일 수 없어요.
create or replace function set_target_pages(p_target uuid, p_pages int) returns void
language plpgsql security definer set search_path=public as $$
declare v_old int; v_max real;
begin
  select t.pages into v_old from targets t join groups g on g.id=t.group_id
   where t.id=p_target and g.owner_id=auth.uid();
  if v_old is null then raise exception '권한이 없어요.'; end if;
  if p_pages is null or p_pages not between 1 and 200 then raise exception '종이는 1~200장까지 정할 수 있어요.'; end if;
  if p_pages = v_old then return; end if;
  select max(y) into v_max from messages where target_id=p_target;
  if v_max is not null and v_max*v_old/p_pages > 99.9 then
    raise exception '이미 쓴 메시지가 있는 곳보다 짧게 줄일 수 없어요.';
  end if;
  update messages set y = y*v_old/p_pages where target_id=p_target;
  update targets set pages=p_pages where id=p_target;
end $$;
revoke execute on function set_target_pages(uuid,int) from public, anon;
grant execute on function set_target_pages(uuid,int) to authenticated;
