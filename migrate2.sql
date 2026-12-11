-- 종이 위 자유 배치 메시지 (기존 add_message는 호환을 위해 유지)
alter table messages
  add column if not exists x real not null default 10,
  add column if not exists y real not null default 10,
  add column if not exists w real not null default 60,
  add column if not exists fs real not null default 5,
  add column if not exists rot real not null default 0,
  add column if not exists font text not null default 'sans';
alter table messages alter column color set default '#222222';
update messages set color='#222222' where color not ilike '#2%';

create or replace function get_board(p_slug text) returns jsonb
language sql security definer set search_path=public as $$
 select jsonb_build_object(
  'group', to_jsonb(g) - 'owner_id',
  'is_owner', g.owner_id = auth.uid(),
  'targets', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'photo_url',t.photo_url,
     'messages', coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'content',m.content,'color',m.color,'created_at',m.created_at,
        'x',m.x,'y',m.y,'w',m.w,'fs',m.fs,'rot',m.rot,'font',m.font) order by m.created_at) from messages m where m.target_id=t.id),'[]'::jsonb)
   ) order by t.created_at) from targets t where t.group_id=g.id),'[]'::jsonb))
 from groups g where g.slug=p_slug $$;

create or replace function add_paper_message(p_target uuid, p_content text, p_x real, p_y real, p_w real, p_fs real, p_rot real, p_color text, p_font text) returns void
language sql security definer set search_path=public as $$
 insert into messages(target_id,content,x,y,w,fs,rot,color,font)
 select id, left(trim(p_content),500),
  least(greatest(p_x,0),95), least(greatest(p_y,0),95), least(greatest(p_w,10),100),
  least(greatest(p_fs,2),14), least(greatest(p_rot,-20),20),
  case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#222222' end,
  case when p_font in ('sans','pen','gaegu') then p_font else 'sans' end
 from targets where id=p_target and char_length(trim(p_content))>0 $$;
grant execute on function add_paper_message(uuid,text,real,real,real,real,real,text,text) to anon, authenticated;
