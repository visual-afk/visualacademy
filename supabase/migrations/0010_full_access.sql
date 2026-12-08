-- 전 강의 무제한 계정 (실장님 등) — SQL Editor 에서 0009 다음에 한 번 실행한다.
-- 여기 등록된 회원은 온라인 강의가 새로 생기거나 온라인으로 바뀌는 순간 무기한·전체 열람 수강권을 받는다.

create table if not exists full_access_profiles (
  profile_id uuid primary key references profiles(id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table full_access_profiles enable row level security;  -- 정책 없음 = 서버 전용

create or replace function grant_full_access_on_online_class() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'online' and (tg_op = 'INSERT' or old.type is distinct from 'online') then
    with ins as (
      insert into enrollments (profile_id, class_id, expires_at, unlock_all, source, note)
      select f.profile_id, new.id, null, true, 'admin', coalesce(f.note, '전 강의 무제한 계정')
      from full_access_profiles f
      on conflict (profile_id, class_id) do update set expires_at = null, unlock_all = true
      returning id
    )
    insert into enrollment_changes (enrollment_id, kind, new_expires_at, reason, actor)
    select id, 'grant', null, '전 강의 무제한 계정 — 온라인 강의 자동 부여', 'system' from ins;
  end if;
  return new;
end $$;

drop trigger if exists classes_full_access on classes;
create trigger classes_full_access
  after insert or update of type on classes
  for each row execute function grant_full_access_on_online_class();

-- 실장님 계정
insert into full_access_profiles (profile_id, note)
values ('a2b98a3d-5396-44e4-ba23-048c4059f8c6', '실장님 계정 — 전 강의 무제한')
on conflict do nothing;
