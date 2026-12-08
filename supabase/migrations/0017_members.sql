-- 회원 관리 (/admin/members) — 0016 다음에 한 번 실행한다.
-- 관리자 메모 · 이용 제한(로그인/신청/작성/시청) · 직접 그룹. 포인트는 0016 의 point_ledger.

alter table profiles add column if not exists admin_memo text;

create table if not exists member_restrictions (
  profile_id uuid primary key references profiles(id) on delete cascade,
  login boolean not null default false,
  apply boolean not null default false,
  write boolean not null default false,
  watch boolean not null default false,
  reason text,
  until date,                                   -- 이 날짜까지 (KST). null = 직접 풀 때까지
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table member_restrictions enable row level security;

create table if not exists member_restriction_log (
  id bigint generated always as identity primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  after jsonb not null,
  actor text not null,
  created_at timestamptz not null default now()
);
alter table member_restriction_log enable row level security;

create table if not exists member_groups (
  id bigint generated always as identity primary key,
  name text not null unique check (char_length(name) between 1 and 30),
  note text,
  created_at timestamptz not null default now()
);
create table if not exists member_group_members (
  group_id bigint not null references member_groups(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  added_at timestamptz not null default now(),
  added_by text,
  primary key (group_id, profile_id)
);
alter table member_groups enable row level security;
alter table member_group_members enable row level security;
