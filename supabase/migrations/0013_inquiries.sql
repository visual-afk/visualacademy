-- 강의 문의 + 문의함 처리 상태·메모·답변 + 공용 설정 저장소 — 0012 다음에 한 번 실행한다.
-- inquiries 를 넓혀 쓴다: 제휴·가맹 폼(kind='partner')은 source='biz', 강의 상세 문의는 source='class'.
-- 이름·연락처·내용 등은 지금처럼 payload jsonb 에 둔다.

alter table inquiries add column if not exists source text not null default 'biz' check (source in ('class','kakao','biz'));
alter table inquiries add column if not exists class_id bigint references classes(id) on delete set null;
alter table inquiries add column if not exists topic text check (topic in ('수업 내용','일정·장소','결제·환불','준비물','기타'));
alter table inquiries add column if not exists is_private boolean not null default false;
alter table inquiries add column if not exists profile_id uuid references profiles(id) on delete set null;
alter table inquiries add column if not exists status text not null default 'new' check (status in ('new','prog','done'));
alter table inquiries add column if not exists memo text;
alter table inquiries add column if not exists reply text;
alter table inquiries add column if not exists replied_at timestamptz;
alter table inquiries add column if not exists status_changed_at timestamptz;
alter table inquiries add column if not exists handled_by text;

-- 예전 handled=true 는 '완료'로
update inquiries set status = 'done' where handled and status = 'new';

create index if not exists inquiries_class_idx on inquiries (class_id, created_at desc) where source = 'class';

-- 관리자 설정 key/value (문의 알림 설정 · 필수 안내 문구 등). 서버(서비스 롤) 전용
create table if not exists site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table site_settings enable row level security;
