-- 비주얼아카데미 사이트(온라인 강의 플레이어) 회원 — 결과를 사이트·카카오 알림톡으로 받으므로 채점 서버가 메일을 보내지 않는다.
-- 사이트(src/lib/twokplan.ts markSiteMember)가 강의 화면을 열 때 채운다. 두 워커의 lib/site.ts 가 읽는다.
create table if not exists site_members (
  email text primary key,            -- 소문자. 이메일 없는 회원은 p-<profile id>@site.visualacademy.co.kr
  profile_id uuid not null,          -- 사이트 profiles.id (알림톡 받을 사람 찾기)
  created_at timestamptz not null default now()
);
create index if not exists site_members_profile_idx on site_members (profile_id);
alter table site_members enable row level security;  -- service key 로만 읽고 쓴다
