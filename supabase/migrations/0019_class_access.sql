-- 비공개 강의 — 여기 적힌 회원만 보고 신청할 수 있다 (예: 결제·환불 실제 테스트용 강의).
-- 한 줄이라도 있으면 그 강의는 목록·검색에서 빠지고, 적힌 회원이 로그인했을 때만 상세·결제 화면이 열린다.
-- 관리자 화면에는 그대로 보인다. 지금은 SQL 로만 넣는다 (관리자 화면 입력은 '그룹 전용 강의' 때 붙일 예정).
-- classes 는 공개 읽기 정책이 있어 회원 id 를 거기 두지 않고 서버 전용 표로 따로 둔다.
create table if not exists class_access (
  class_id bigint not null references classes(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (class_id, profile_id)
);
alter table class_access enable row level security;  -- 정책 없음 = 서버(서비스 롤) 전용
