-- =====================================================================
-- 2000플랜 워크시트 채점 시스템 — Supabase 스키마 (풀버전, 8표)
-- Supabase SQL Editor에 통째로 붙여넣고 실행하세요.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- groups — 단체(매장)
-- ---------------------------------------------------------------------
create table if not exists groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  admin_email text not null,
  seat_count  int  not null default 1,
  expires_at  timestamptz,                 -- 단체 수강 만료일 (멤버가 상속). 비우면 등록 시 12개월 기본
  created_at  timestamptz not null default now()
);
-- 기존 테이블 재실행 시 컬럼 보강:
alter table groups add column if not exists expires_at timestamptz;
create index if not exists idx_groups_admin_email on groups (lower(admin_email));

-- ---------------------------------------------------------------------
-- users — 수강생 (email = 로그인 키, 초기 수동 등록)
-- ---------------------------------------------------------------------
create table if not exists users (
  id           uuid primary key default gen_random_uuid(),
  email        text not null unique,         -- 결제 이메일 = 로그인 키 (운영자가 사전등록)
  name         text,                         -- 닉네임. 비어 있으면 학생이 첫 사용 때 셀프 입력
  salon_name   text,                         -- 살롱(매장)명. 학생 셀프 입력 (이메일 헤더/매장 묶기용)
  type         text not null default 'individual'
                 check (type in ('individual', 'team_member', 'team_admin')),
  group_id     uuid references groups(id) on delete set null,
  purchased_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  created_at   timestamptz not null default now()
);

-- 기존 테이블이 이미 있다면 (재실행 시) 컬럼 보강:
alter table users alter column name drop not null;
alter table users add column if not exists salon_name text;
create index if not exists idx_users_email   on users (lower(email));
create index if not exists idx_users_group_id on users (group_id);

-- ---------------------------------------------------------------------
-- worksheets — 파트/강의별 문항 + 채점 기준 + 대본 (기존 prompts 확장)
-- questions JSON 항목 예:
--   {"key":"q1","q":"문항","type":"text|number","unit":"만원",
--    "benchmark_key":"객단가","key_point":"채점 방향","min_len":40}
-- ---------------------------------------------------------------------
create table if not exists worksheets (
  id             uuid primary key default gen_random_uuid(),
  part           int  not null,
  lecture        int  not null,
  title          text,
  questions      jsonb not null default '[]'::jsonb,
  system_prompt  text not null,
  lecture_script text,
  max_score      int  not null default 100,
  updated_at     timestamptz not null default now(),
  unique (part, lecture)
);

-- ---------------------------------------------------------------------
-- 참조 표 4개 (유경팀이 구글시트로 채움 → 임포트)
-- ---------------------------------------------------------------------

-- benchmarks — 이천 기준 숫자 (① 나의 현실 숫자)
create table if not exists benchmarks (
  metric_key  text primary key,        -- worksheets.questions.benchmark_key 와 연결
  label       text not null,
  ideal_value numeric not null,
  unit        text,
  note        text
);

-- types — 7유형 정의 (② 유형 진단)
create table if not exists types (
  code        text primary key,
  name        text not null,
  domain      text,                     -- 세일즈/데이터/브랜딩/리텐션 등
  criteria    jsonb not null default '[]'::jsonb,  -- 판정 체크리스트 (문자열 배열)
  description text
);

-- personas — 교안 속 인물 (④ 나와 비슷한 인물)
create table if not exists personas (
  code  text primary key,
  name  text not null,
  stats jsonb not null default '{}'::jsonb,  -- {"객단가":"3.5만", ...}
  story text
);

-- lectures — 강의 카탈로그 (⑤ 추천 · ⑦ 다음예고 · ⑧ 2000클럽 카운트)
create table if not exists lectures (
  part       int not null,
  lecture    int not null,
  title      text not null,
  topic_tags jsonb not null default '[]'::jsonb,
  summary    text,
  primary key (part, lecture)
);

-- ---------------------------------------------------------------------
-- submissions — 제출 + 채점 결과 (핵심 테이블)
-- feedback JSON = 이메일 8섹션 전체 (reality_numbers, type_diagnosis,
--   per_question, similar_persona, recommended_lectures, weekly_mission,
--   next_worksheet_preview, summary)
-- ---------------------------------------------------------------------
create table if not exists submissions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  part         int  not null,
  lecture      int  not null,
  attempt      int  not null,
  answers      jsonb not null,
  score        int,
  feedback     jsonb,
  email_html   text,
  status       text not null default 'pending'
                 check (status in ('pending', 'scored', 'error')),
  error_msg    text,
  submitted_at timestamptz not null default now(),
  scored_at    timestamptz,
  unique (user_id, part, lecture, attempt)
);
create index if not exists idx_subs_user_part_lec on submissions (user_id, part, lecture);
create index if not exists idx_subs_user          on submissions (user_id);
create index if not exists idx_subs_status        on submissions (status);

-- =====================================================================
-- RLS — service_role(백엔드)만 통과. anon/authenticated는 정책 없음=차단.
-- =====================================================================
alter table groups      enable row level security;
alter table users       enable row level security;
alter table worksheets  enable row level security;
alter table benchmarks  enable row level security;
alter table types       enable row level security;
alter table personas    enable row level security;
alter table lectures    enable row level security;
alter table submissions enable row level security;

-- =====================================================================
-- 테스트 유저 수동 등록 예시 (필요 시 주석 해제)
-- =====================================================================
-- 개인 (이메일만 등록 — 닉네임·살롱은 학생이 첫 사용 때 셀프 입력)
-- insert into users (email, type, expires_at)
-- values ('test1@example.com', 'individual', now() + interval '12 months');
--
-- 단체 (기업): 성연이 결제 시 groups 1줄만 사전생성 → 원장이 register 페이지에서 좌석을 셀프 등록.
-- (원장은 결과 사본만 받는 관찰자라 users 행은 불필요. admin_email + seat_count + expires_at만 세팅)
-- insert into groups (name, admin_email, seat_count, expires_at)
-- values ('신사점', 'owner@example.com', 3, now() + interval '12 months');
-- 이후 원장이 register에서 디자이너 이메일+닉네임을 좌석 수만큼 입력하면 team_member로 자동 생성됨.
