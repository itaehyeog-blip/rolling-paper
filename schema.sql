-- Supabase SQL Editor에서 실행
create table groups(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  description text default '',
  is_public boolean not null default false,
  slug text not null unique default substr(replace(gen_random_uuid()::text,'-',''),1,12),
  created_at timestamptz default now());
create table targets(
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  description text default '',
  photo_url text,
  created_at timestamptz default now());
-- 작성자 정보 컬럼 없음 = 완전 익명
create table messages(
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null references targets on delete cascade,
  content text not null check (char_length(content) between 1 and 500),
  color text default '#fff3a3',
  created_at timestamptz default now());

alter table groups enable row level security;
alter table targets enable row level security;
alter table messages enable row level security;

create policy g_sel on groups for select using (is_public or owner_id=auth.uid());
create policy g_ins on groups for insert to authenticated with check (owner_id=auth.uid());
create policy g_upd on groups for update to authenticated using (owner_id=auth.uid());
create policy g_del on groups for delete to authenticated using (owner_id=auth.uid());

create policy t_all on targets for all to authenticated
  using (exists(select 1 from groups g where g.id=group_id and g.owner_id=auth.uid()))
  with check (exists(select 1 from groups g where g.id=group_id and g.owner_id=auth.uid()));

create policy m_del on messages for delete to authenticated
  using (exists(select 1 from targets t join groups g on g.id=t.group_id where t.id=target_id and g.owner_id=auth.uid()));

-- 방문자용 RPC (링크 전용 그룹은 slug를 알아야만 조회)
create or replace function get_board(p_slug text) returns jsonb
language sql security definer set search_path=public as $$
 select jsonb_build_object(
  'group', to_jsonb(g) - 'owner_id',
  'is_owner', g.owner_id = auth.uid(),
  'targets', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'photo_url',t.photo_url,
     'messages', coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'content',m.content,'color',m.color,'created_at',m.created_at) order by m.created_at) from messages m where m.target_id=t.id),'[]'::jsonb)
   ) order by t.created_at) from targets t where t.group_id=g.id),'[]'::jsonb))
 from groups g where g.slug=p_slug $$;

create or replace function add_message(p_target uuid, p_content text, p_color text) returns void
language sql security definer set search_path=public as $$
 insert into messages(target_id,content,color) select id,left(trim(p_content),500),p_color from targets where id=p_target and char_length(trim(p_content))>0 $$;

grant execute on function get_board(text), add_message(uuid,text,text) to anon, authenticated;

insert into storage.buckets(id,name,public) values('photos','photos',true) on conflict do nothing;
create policy p_up on storage.objects for insert to authenticated with check (bucket_id='photos');
create policy p_rd on storage.objects for select using (bucket_id='photos');
