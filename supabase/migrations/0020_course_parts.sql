-- 온라인 강의 PART(묶음) · 자료 첨부 — SQL Editor 에서 0019 다음에 한 번 실행한다.
-- 관리자 "영상 구성"(시안 12.08): PART 없이 영상만 / PART로 나누기, 영상·PART마다 자료(워크시트·PPT·교과서)를 올린다.
-- 이 SQL 을 실행하기 전에는 영상 목록이 예전처럼 PART 없이 한 줄로 보이고, 자료 칸은 저장되지 않는다.

-- PART — 강의마다 순서대로. PART 없이 영상만 쓰는 강의는 제목이 빈 PART 하나에 영상이 모두 들어간다 (그 PART 의 자료 = 강의 자료)
create table if not exists class_parts (
  id uuid primary key default gen_random_uuid(),
  class_id bigint not null references classes(id) on delete cascade,
  sort_order int not null default 0,
  title text not null default '',
  -- [{ path, name, size }] — 파일은 비공개 버킷 class-files 에 있고, 수강생은 서버가 확인한 뒤 잠깐 열리는 주소로 받는다
  files jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists class_parts_class_idx on class_parts(class_id, sort_order);
alter table class_parts enable row level security;  -- 정책 없음 = 서버 전용

alter table class_videos add column if not exists part_id uuid references class_parts(id) on delete set null;
alter table class_videos add column if not exists files jsonb not null default '[]'::jsonb;

-- 자료 파일 버킷 (비공개)
insert into storage.buckets (id, name, public) values ('class-files', 'class-files', false) on conflict (id) do nothing;
