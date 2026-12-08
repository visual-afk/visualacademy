-- =====================================================================
-- 오토사장반 워크시트 — Supabase 스키마
-- ★ 기존 2000플랜 Supabase 프로젝트를 그대로 재사용합니다(무료 티어 = 프로젝트 2개 제한).
--   2000플랜의 submissions 표와 충돌하지 않도록 autoceo_ 접두사 테이블을 씁니다.
-- 2000플랜과 같은 프로젝트의 SQL Editor에 붙여넣고 실행하세요.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- autoceo_submissions — 파트 공용 제출 + AI 첨삭 결과
--   data       = 프론트 localStorage 구조 전체 (PART별 step 구조)
--   feedback   = AI 구조화 첨삭 (PART0: casting/number/vision/decision/statement/summary)
--   scored_at  = cron claim(점유) 타임스탬프 겸 채점 완료 시각
-- 이메일을 키로 이후 파트에서 조회 → 파트 간 데이터 연동 (PRD 부록 B)
-- ---------------------------------------------------------------------
create table if not exists autoceo_submissions (
  id                uuid primary key default gen_random_uuid(),
  email             text not null,
  part_number       int  not null,
  data              jsonb not null,
  marketing_consent boolean not null default false,
  status            text not null default 'pending'
                      check (status in ('pending','scored','error')),
  feedback          jsonb,
  email_html        text,
  error_msg         text,
  created_at        timestamptz not null default now(),
  scored_at         timestamptz
);

create index if not exists idx_autoceo_sub_email  on autoceo_submissions (lower(email));
create index if not exists idx_autoceo_sub_status on autoceo_submissions (status);
create index if not exists idx_autoceo_sub_part   on autoceo_submissions (part_number);

-- =====================================================================
-- RLS — service_role(백엔드)만 통과. anon/authenticated는 정책 없음=차단.
-- (2000플랜과 동일한 service_role 키를 autoceo Worker에도 그대로 등록)
-- =====================================================================
alter table autoceo_submissions enable row level security;

-- ---------------------------------------------------------------------
-- users(2000플랜과 공유) 보강 — 오토사장반 등록 페이지(register.html)에서
--   대표 휴대폰 + 워크시트 진행 알림톡 수신 동의를 받는다.
-- 이미 존재하면 무시(if not exists)되므로 재실행 안전.
-- ---------------------------------------------------------------------
alter table users add column if not exists phone            text;
alter table users add column if not exists alimtalk_consent boolean not null default false;
