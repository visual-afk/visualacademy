-- 디자인 모드 게시 (/admin/design) — 0017 다음에 한 번 실행한다.
-- 게시본은 page_contents 한 줄(페이지별), 게시할 때마다 page_content_versions 에 한 줄씩 쌓는다.
-- 사진은 JSON 안에 넣지 않고 class-images 버킷 content/ 아래에 올린 주소만 담는다.

create table if not exists page_contents (
  page text primary key check (page in ('main','list','detail','about','greeting','my','pay','login')),
  data jsonb not null,
  schema smallint not null default 4,          -- 콘텐츠 구조 버전 (DesignMode LS v4 와 같은 숫자)
  version int not null,                        -- 지금 게시 중인 page_content_versions.version
  published_at timestamptz not null default now(),
  published_by text
);
alter table page_contents enable row level security;  -- 정책 없음 = 서버(서비스 롤) 전용

create table if not exists page_content_versions (
  id bigint generated always as identity primary key,
  page text not null check (page in ('main','list','detail','about','greeting','my','pay','login')),
  version int not null,
  data jsonb not null,
  schema smallint not null default 4,
  note text,
  created_at timestamptz not null default now(),
  created_by text,
  unique (page, version)
);
alter table page_content_versions enable row level security;
