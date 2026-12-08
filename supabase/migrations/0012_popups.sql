-- 팝업 · 프로모션 (/admin/popups) — 0011 다음에 한 번 실행한다.
-- 시간은 관리자 화면에서 한국 시간으로 입력하고 timestamptz 로 저장한다.
-- 이미지는 class-images 버킷의 popups/ 아래에 올린다 (관리자만 서명 주소로 업로드, 공개 읽기).

create table if not exists popups (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 40),
  starts_at timestamptz not null,
  ends_at timestamptz,                                   -- null = 끌 때까지 계속
  image_url text not null,
  image_mobile_url text,                                 -- null = image_url 그대로
  link_url text,
  link_new_tab boolean not null default false,
  show_pc boolean not null default true,
  show_mobile boolean not null default true,
  page_kind text not null default 'home' check (page_kind in ('home','all','path','course')),
  page_path text,
  class_id bigint references classes(id) on delete set null,
  audience text not null default 'all' check (audience in ('all','member')),
  form text not null default 'layer' check (form in ('layer','banner')),
  pc_position text not null default 'c' check (pc_position in ('c','tl','tr','bl','br')),
  pc_width int not null default 320 check (pc_width between 120 and 1200),
  show_footer boolean not null default true,
  close_button text not null default 'x' check (close_button in ('x','today','none')),
  priority smallint check (priority between 1 and 99),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint popups_device_check check (show_pc or show_mobile),
  constraint popups_period_check check (ends_at is null or ends_at > starts_at),
  constraint popups_page_check check (
    (page_kind <> 'path' or coalesce(page_path, '') <> '') and (page_kind <> 'course' or class_id is not null)
  )
);
create index if not exists popups_live_idx on popups (enabled, starts_at, ends_at);
alter table popups enable row level security;  -- 정책 없음 = 서버(서비스 롤) 전용

-- 코드에 박혀 있던 '홈페이지 이전 안내' 팝업(NoticePopup)을 관리자 팝업으로 옮긴다
insert into popups (title, starts_at, ends_at, image_url, page_kind, form, pc_position, pc_width, show_footer, close_button)
select '홈페이지 이전 안내', '2026-12-08 00:00+09', '2026-12-31 23:59:59+09', '/images/popup/homepage-move.png', 'home', 'layer', 'c', 440, false, 'today'
where not exists (select 1 from popups where title = '홈페이지 이전 안내');
