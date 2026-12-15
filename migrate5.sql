-- 소그룹: 그룹 안에서 대상을 나누는 이름표 (예: 소속, 반, 팀). 비워 두면 소그룹 없음
-- migrate4.sql 다음에 Supabase SQL Editor에서 실행
alter table targets add column if not exists team text not null default ''
  check (char_length(team) <= 30);

-- get_board에 team 추가 (나머지는 migrate4와 같음)
create or replace function get_board(p_slug text) returns jsonb
language sql security definer set search_path=public as $$
 select jsonb_build_object(
  'group', to_jsonb(g) - 'owner_id',
  'is_owner', g.owner_id = auth.uid(),
  'targets', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'photo_url',t.photo_url,'team',t.team,
     'messages', coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'content',m.content,'color',m.color,'created_at',m.created_at,
        'x',m.x,'y',m.y,'w',m.w,'fs',m.fs,'rot',m.rot,'font',m.font) order by m.created_at) from messages m where m.target_id=t.id),'[]'::jsonb)
   ) order by t.created_at) from targets t where t.group_id=g.id),'[]'::jsonb))
 from groups g where g.slug=p_slug $$;
grant execute on function get_board(text) to anon, authenticated;

-- 글 기울기 제한 없앰 (-20~20도 -> 한 바퀴 전체). 나머지는 migrate4와 같음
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
    least(greatest(p_fs,2),14), least(greatest(p_rot,-180),180),
    case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#222222' end,
    case when p_font in ('sans','pen','gaegu') then p_font else 'sans' end);
  insert into message_rate(ip_hash,target_id) values(v_hash,p_target);
end $$;
grant execute on function add_paper_message(uuid,text,real,real,real,real,real,text,text) to anon, authenticated;
