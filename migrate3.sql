-- migrate3.sql: 악용 방지 (schema.sql, migrate2.sql 다음에 Supabase SQL Editor에서 실행)
-- 여러 번 실행해도 안전하도록 작성했어요.

------------------------------------------------------------------
-- 1) 익명 메시지 작성 속도 제한
------------------------------------------------------------------
-- 작성자를 메시지에 남기지 않기 위해 별도 기록 테이블에 IP 해시만 잠깐 보관합니다.
-- RLS를 켜고 정책을 만들지 않았으므로 anon/authenticated는 이 테이블을 직접 읽거나 쓸 수 없어요.
create table if not exists message_rate(
  id bigint generated always as identity primary key,
  ip_hash text not null,
  target_id uuid not null,
  created_at timestamptz not null default now());
create index if not exists message_rate_ip_idx on message_rate(ip_hash, created_at);
create index if not exists message_rate_target_idx on message_rate(target_id, created_at);
alter table message_rate enable row level security;

-- 한도: 한 반(40명 안팎)이 한 시간 안에 서로의 종이에 여러 번 써도 걸리지 않고,
-- 스크립트로 쏟아붓는 공격만 막는 정도로 잡았어요. 필요하면 숫자만 바꿔 다시 실행하세요.
--   같은 IP: 1분 10개, 1시간 100개
--   한 대상에 전체: 1시간 300개, 누적 5000개 (전체 공개로 여러 곳에서 받아도 넉넉하게, 무한정 쌓이는 것만 막음)
create or replace function add_paper_message(p_target uuid, p_content text, p_x real, p_y real, p_w real, p_fs real, p_rot real, p_color text, p_font text) returns void
language plpgsql security definer set search_path=public as $$
declare
  v_ip text;
  v_hash text;
begin
  if not exists(select 1 from targets where id=p_target) then
    raise exception '대상을 찾을 수 없어요.';
  end if;
  if char_length(trim(coalesce(p_content,'')))=0 then
    raise exception '내용을 입력하세요.';
  end if;

  -- Supabase(PostgREST)가 넘겨주는 요청 헤더에서 접속 IP를 읽습니다. (추정: 첫 번째 x-forwarded-for 값이 실제 IP)
  v_ip := split_part(coalesce(nullif(current_setting('request.headers', true),'')::json->>'x-forwarded-for',
                              nullif(current_setting('request.headers', true),'')::json->>'cf-connecting-ip', 'unknown'), ',', 1);
  -- IP 원문은 저장하지 않고 날짜와 섞은 해시만 저장
  v_hash := md5(trim(v_ip) || ':' || current_date::text);

  -- 오래된 기록 정리 (1시간보다 오래된 건 필요 없음)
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

  insert into messages(target_id,content,x,y,w,fs,rot,color,font)
  values(p_target, left(trim(p_content),500),
    least(greatest(p_x,0),95), least(greatest(p_y,0),95), least(greatest(p_w,10),100),
    least(greatest(p_fs,2),14), least(greatest(p_rot,-20),20),
    case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#222222' end,
    case when p_font in ('sans','pen','gaegu') then p_font else 'sans' end);

  insert into message_rate(ip_hash,target_id) values(v_hash,p_target);
end $$;
grant execute on function add_paper_message(uuid,text,real,real,real,real,real,text,text) to anon, authenticated;

-- 예전 add_message는 앱에서 더 이상 쓰지 않고 제한도 없으므로 막습니다.
revoke execute on function add_message(uuid,text,text) from public, anon, authenticated;

------------------------------------------------------------------
-- 2) 사진 업로드 제한
------------------------------------------------------------------
-- 크기 5MB, 이미지 형식만 (추정값)
update storage.buckets
  set file_size_limit = 5*1024*1024,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif']
  where id='photos';

-- 업로드는 자기 폴더(<user id>/...)에만
drop policy if exists p_up on storage.objects;
create policy p_up on storage.objects for insert to authenticated
  with check (bucket_id='photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 자기 폴더의 사진만 삭제 가능 (대상 삭제 시 앱이 사진을 지울 때 필요)
drop policy if exists p_del on storage.objects;
create policy p_del on storage.objects for delete to authenticated
  using (bucket_id='photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 참고: 사진 파일은 SQL로 지우면 실제 파일이 남으므로(Supabase 권장 사항),
-- 대상 삭제 시 사진 삭제는 app.js에서 Storage API로 처리합니다.
