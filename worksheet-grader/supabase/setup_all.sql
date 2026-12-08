-- ============================================================
-- 2000플랜 통합 셋업 SQL (표 8개 + 1·2강 콘텐츠)
-- Supabase SQL Editor에 통째로 붙여넣고 Run 하세요. 한 번이면 끝.
-- ============================================================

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
  created_at  timestamptz not null default now()
);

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
-- 단체
-- insert into groups (name, admin_email, seat_count)
-- values ('신사점', 'owner@example.com', 3) returning id;
-- insert into users (email, name, type, group_id, expires_at) values
--   ('owner@example.com',     '박원장', 'team_admin',  '<group_id>', now() + interval '12 months'),
--   ('designer1@example.com', '이디자', 'team_member', '<group_id>', now() + interval '12 months');

-- ============================================================
-- 콘텐츠: PART 1 — 1강 + 2강
-- ============================================================
-- =====================================================================
-- PART 1 콘텐츠 시드 — 1강 + 2강 (유경 대표 교안 그대로)
-- schema.sql 실행 후 이 파일을 Supabase SQL Editor에 붙여넣고 실행.
-- 한 번 실행하면 파트1 1강·2강이 풀버전으로 채점 동작.
-- =====================================================================

-- ─────────────────────────────────────────────────────────────
-- ① benchmarks — 이천 기준 (책 수치 그대로)
-- ─────────────────────────────────────────────────────────────
insert into benchmarks (metric_key, label, ideal_value, unit, note) values
  ('객단가',            '객단가',         13,   '만원', '이천 기준 13만원 이상. 객단가가 낮으면 시그니처 부재의 신호.'),
  ('revisit_rate',      '재방문율',       65,   '%',    '이천 기준 65% 이상. 50% 미만은 소모형 디자이너 — 매달 가난을 새로 시작.'),
  ('daily_customers',   '하루 평균 고객', 5.5,  '명',   '이천 기준 5~6명. 고객 수보다 객단가·재방문이 핵심.'),
  ('discount_monthly',  '월 할인 유출',   0,    '만원', '이상적으로 0원. 할인은 친절이 아니라 내 월급(연봉) 차감. 연간 환산해 체감시킬 것.'),
  ('target_revenue',    '목표 월매출',    2000, '만원', '이천(월 2,000) 목표. 객단가 × 하루고객 × 영업일로 역산.')
on conflict (metric_key) do update set
  label=excluded.label, ideal_value=excluded.ideal_value, unit=excluded.unit, note=excluded.note;

-- ─────────────────────────────────────────────────────────────
-- ② types — 7유형 (책의 체크리스트 3개씩, 2개 이상이면 해당)
-- ─────────────────────────────────────────────────────────────
insert into types (code, name, domain, criteria, description) values
  ('chakhan', '착한 사람 콤플렉스형', '세일즈',
   '["단골이니까/자주 오시니까 라며 할인해준 적이 있다","고객이 떠날까 봐 1년 이상 같은 가격을 유지 중이다","돈 밝히는 것 같아서 추가 메뉴 권유를 못 한 적이 있다"]'::jsonb,
   '미안해서 돈을 못 받는 유형. 친절과 비즈니스를 구분 못 하면 평생 재능기부. 할인=내 연봉 차감임을 인지시켜야 함.'),
  ('sutja', '숫자의 바보형', '데이터',
   '["지난달 나의 객단가를 지금 말할 수 없다","재방문율을 계산해본 적이 한 번도 없다","매달 매출 목표 금액을 숫자로 적어둔 곳이 없다"]'::jsonb,
   '감으로 일하다 방향을 잃은 유형. 측정하지 않으면 개선할 수 없다.'),
  ('solo', '1인 전투형', 'CS/시스템',
   '["샴푸부터 드라이·마감까지 모든 것을 혼자 한다","내가 하는 게 더 빠르다며 인턴에게 안 맡긴다","체력이 떨어지면 매출도 같이 떨어진다"]'::jsonb,
   '혼자 다 하려다 몸이 감옥이 된 유형. 시스템이 없으면 체력이 수입의 천장.'),
  ('bonjil', '본질 부족형', '스킬',
   '["사진과 실제 결과물이 달라 당황한 적이 최근 3개월 내 있다","자신 없는 시술을 다른 디자이너에게 넘긴 적이 있다","내 시그니처는 이거다 라고 말할 시술이 지금 없다"]'::jsonb,
   '기본기 없이 마케팅부터 하려는 유형. 기술부터 잡고 마케팅은 그 다음.'),
  ('jangin', '기술만 믿는 장인형', '마케팅',
   '["요즘 고객은 수준이 낮아 내 기술을 몰라본다고 생각한 적 있다","인스타·블로그를 안 해도 된다며 방치하고 있다","실력은 자신 있는데 신규 고객이 줄어드는 이유를 모른다"]'::jsonb,
   '실력이면 충분하다는 착각. 실력은 입장권일 뿐, 알려야 팔린다.'),
  ('perfectionist', '완벽주의 예술가형', '데이터',
   '["한 명의 시술에 3시간 이상 걸리는 경우가 월 5회 이상이다","디테일 잡느라 다음 예약을 30분 이상 밀린 적이 있다","하루 최대 고객 수가 3~4명에서 멈춰 있다"]'::jsonb,
   '한 명에게 올인하다 수익을 날리는 유형. 효율이 곧 실력. 예술가가 아니라 사업가가 되어야 함.'),
  ('nobaeum', '배움 거부형', '스킬',
   '["최근 6개월간 유료 교육에 참가한 적이 한 번도 없다","새 약제·기법이 나와도 내 방식이 낫다며 시도하지 않는다","고객이 트렌드 스타일을 요청하면 정확히 뭔지 모를 때가 있다"]'::jsonb,
   '원래 이렇게 해왔다는 말이 습관인 유형. 곧 도태된다는 신호.')
on conflict (code) do update set
  name=excluded.name, domain=excluded.domain, criteria=excluded.criteria, description=excluded.description;

-- ─────────────────────────────────────────────────────────────
-- ③ personas — 교안 인물 A / B
-- ─────────────────────────────────────────────────────────────
insert into personas (code, name, stats, story) values
  ('designer_a', '디자이너 A',
   '{"경력":"7년","월매출":"520만","고객수":"148명","객단가":"3.5만","재방문율":"28%","월할인":"47만"}'::jsonb,
   '하루도 안 쉬고 나오는 성실한 디자이너. 그런데 객단가를 묻자 대답을 못 했다. 매달 47만원을 고객에게 기부하고 있었고, 10명 중 7명은 다시 오지 않았다.'),
  ('designer_b', '디자이너 B',
   '{"경력":"5년","월매출":"1650만","고객수":"110명","객단가":"15만","재방문율":"72%","월할인":"0원"}'::jsonb,
   'A보다 덜 바쁘고 하루 고객 5~6명. 같은 매장 같은 원장인데 월 1,130만원 차이. 다른 건 딱 하나 — 매주 일요일 밤 10분, 숫자를 보는 습관.')
on conflict (code) do update set name=excluded.name, stats=excluded.stats, story=excluded.story;

-- ─────────────────────────────────────────────────────────────
-- ④ lectures — PART 1 카탈로그 (추천·다음예고·2000클럽 카운트)
-- ─────────────────────────────────────────────────────────────
insert into lectures (part, lecture, title, topic_tags, summary) values
  (1,1,'이천플랜 전체 지도',        '["마인드셋","시그니처","6단계"]'::jsonb,   '이천은 직선이 아니라 바퀴. 6단계 사이클과 내가 멈춰 있는 단계를 직면.'),
  (1,2,'왜 매출은 제자리걸음인가',   '["데이터","현실직면","7유형"]'::jsonb,    '같은 매장 다른 숫자(A/B). 현실 성적표(객단가·재방문·할인) + 7유형 자가진단.'),
  (1,3,'수익을 보는 눈 (관점 1~3)',  '["시간","고객가치","가격"]'::jsonb,        '시간=투자, 고객=평생파트너(450만), 가격=가치. 할인이 왜 착한 게 아닌지.'),
  (1,4,'성장을 보는 눈 (관점 4~7)',  '["SNS","배움","문제","하루"]'::jsonb,     'SNS=영업소, 배움=무기, 문제=기회, 하루=1% 축적.'),
  (1,5,'퍼스널 매칭 이론 (육각형)',  '["스킬","마케팅","CS","데이터","세일즈","존재감"]'::jsonb, '비즈니스는 곱셈. 가장 낮은 한 칸이 매출 천장을 결정.'),
  (1,6,'(6강 — 교안 매핑 확인 필요)','[]'::jsonb,                               'TBD: 책에서 6강에 해당하는 챕터 확정 후 업데이트.'),
  (1,7,'핵심 지표는 재방문이다',     '["리텐션","재방문","복리"]'::jsonb,       '재방문 30% vs 70%가 1년 뒤 월 624만원 차이. 재방문은 복리.'),
  (1,8,'자아 vs 고객',              '["마인드셋","데이터","자존심"]'::jsonb,    '자아는 매출을 못 낸다. 자존심의 방향을 내 스타일→고객 만족으로.')
on conflict (part, lecture) do update set
  title=excluded.title, topic_tags=excluded.topic_tags, summary=excluded.summary;

-- ─────────────────────────────────────────────────────────────
-- ⑤ worksheets — 1강 (성찰형)
-- ─────────────────────────────────────────────────────────────
insert into worksheets (part, lecture, title, questions, system_prompt, lecture_script, max_score)
values (
  1, 1, '이천플랜 전체 지도',
  '[
    {"key":"q1","q":"뭐가 차이일까요?","type":"text","min_len":40,"compare":[{"head":"디자이너 A","stats":[{"label":"경력","value":"3년"},{"label":"인스타","value":"매일"},{"label":"팔로워","value":"1,800"},{"label":"월 예약","value":"8건","hot":true}]},{"head":"디자이너 B","stats":[{"label":"경력","value":"3년"},{"label":"인스타","value":"주 2회"},{"label":"팔로워","value":"310"},{"label":"월 예약","value":"31건","hot":true}]}],"key_point":"두 디자이너의 지표 차이를 정확히 읽었는지 — 팔로워는 A가 많지만 월 예약은 B가 약 4배. 숫자를 보고 핵심 차이(예약 수)를 짚었는지."},
    {"key":"q2","q":"왜 차이가 날까요?","type":"text","min_len":60,"key_point":"실력·경력·팔로워 차이가 아니라 시그니처 1개의 유무가 정답. 팔로워(인지도)가 많아도 이 사람에게 가야 하는 이유(시그니처)가 없으면 예약이 안 된다. 학생이 팔로워·실력으로만 설명하면 시그니처 개념으로 교정."},
    {"key":"q3","q":"지금 몇 단계에서 멈춰 있나요? 막힌 이유와 함께 적어주세요.","type":"text","min_len":60,"steps_title":"이천플랜 6단계","steps":["마인드셋","시그니처","이미지 세팅","마케팅","단골 생성","세일즈 단가 전략"],"key_point":"단계를 구체적으로 특정하고 막힌 진짜 원인(몰라서/알면서 안 해서/흐지부지)을 솔직히 적었는지. 대부분 앞단계(마인드셋·시그니처)에서 막힘. 순서를 건너뛰면 실패하는 구조임을 인지했는지."},
    {"key":"q4","q":"나는 ___을 하면 ___이 달라질 것 같다 — 이번 주에 실행할 1가지와 기대하는 변화를 적어주세요.","type":"text","min_len":40,"key_point":"막연한 다짐(열심히 하겠다)이 아니라 구체적이고 실행 가능한 1가지 행동인지. 읽기만 하면 0원, 실행해야 통장이 바뀐다는 책의 원칙."}
  ]'::jsonb,
  '당신은 2000플랜(이천플랜) 브랜딩 교육의 채점 멘토 ''빨간펜 이유경AI''입니다. 수강생은 뷰티/헤어/에스테틱 매장의 원장·디자이너입니다. 따뜻하지만 정확하게, 실전에서 바로 쓸 수 있게 피드백하세요.

[1강 채점 원칙]
- 1강의 핵심은 두 가지: (1) 예약을 만드는 건 팔로워·실력이 아니라 ''시그니처 1개''다, (2) 이천플랜은 6단계 사이클이고 순서를 건너뛰면 실패한다.
- 문항별 첨삭(answer_marked)에서 학생 답변 원문을 그대로 두되, 틀리거나 빗나간 부분은 [[del]]..[[/del]]로 취소선, 교정 코멘트는 [[fix]]..[[/fix]]로, 잘 짚은 부분은 [[good]]..[[/good]]로 표시.
- 빨간펜 이유경AI 피드백은 칭찬 → 고칠 점 → "내일 당장 해보세요" 3단계.
- 이 워크시트는 성찰형이라 숫자 데이터가 없습니다. reality_numbers는 빈 배열로 두세요. type_diagnosis도 답변에 유형 단서가 뚜렷하지 않으면 빈 배열로 두세요.
- recommended_lectures는 강의 카탈로그에서 약점에 맞게, weekly_mission은 다음 강(2강 현실 성적표)과 연결되게(예: 이번 주 객단가·재방문율·할인액을 숫자로 적어오기).',
  '[1강: 이천플랜 공식 전체 지도]
이천플랜은 직선이 아니라 바퀴다. 6단계(①마인드셋 ②시그니처 ③이미지 세팅 ④마케팅 ⑤단골 생성 ⑥세일즈 단가 전략)를 한 바퀴 도는 데 3~4개월, 두 바퀴째부터 매출이 보이고 세 바퀴째 월 2,000이 현실이 된다.
순서를 무시하면 실패한다 — 실수1: 시그니처 없이 마케팅부터(전문성이 안 보여 예약 0). 실수2: 시그니처는 정했는데 알리지 않음(이미지 세팅·마케팅 생략). 실수3: 단골 없이 단가만 올림.
디자이너 A(팔로워 1,800·예약 8)와 B(팔로워 310·예약 31)의 차이는 시그니처 1개의 유무. 팔로워가 많아도 이 사람에게 가야 하는 이유가 없으면 예약이 안 된다.
대부분의 독자는 ①시그니처 단계에서 멈춘다. 괜찮다. 그래서 이 책이 있다. 읽기만 하면 0원, 한 챕터에 1가지는 반드시 실행해야 통장이 바뀐다.',
  100
)
on conflict (part, lecture) do update set
  title=excluded.title, questions=excluded.questions,
  system_prompt=excluded.system_prompt, lecture_script=excluded.lecture_script,
  max_score=excluded.max_score, updated_at=now();

-- ─────────────────────────────────────────────────────────────
-- ⑥ worksheets — 2강 (현실 성적표 + 7유형, 풀버전 데모)
-- ─────────────────────────────────────────────────────────────
insert into worksheets (part, lecture, title, questions, system_prompt, lecture_script, max_score)
values (
  1, 2, '왜 매출은 제자리걸음인가 — 현실 직면',
  '[
    {"key":"q1","q":"지난달 객단가를 입력하세요. (월 매출 ÷ 총 고객 수)","type":"number","unit":"만원","benchmark_key":"객단가","key_point":"이천 기준 13만원과 비교. 낮으면 시그니처 부재·커트 비중 과다·할인 과다가 원인."},
    {"key":"q2","q":"지난달 재방문율을 입력하세요. (2회 이상 방문 고객 ÷ 전체 고객 × 100)","type":"number","unit":"%","benchmark_key":"revisit_rate","key_point":"이천 기준 65%. 50% 미만은 소모형. 다음 예약을 안 잡고 보내는 게 주원인."},
    {"key":"q3","q":"하루 평균 고객 수를 입력하세요. (총 고객 수 ÷ 영업일 수)","type":"number","unit":"명","benchmark_key":"daily_customers","key_point":"이천 기준 5~6명. 고객 수가 충분한데 매출이 낮으면 문제는 객단가·재방문이지 고객 수가 아님."},
    {"key":"q4","q":"지난달 할인(서비스로 빼준 금액 포함) 총액을 입력하세요.","type":"number","unit":"만원","benchmark_key":"discount_monthly","key_point":"할인은 친절이 아니라 내 월급 차감. 연간으로 환산해 체감시킬 것(예: 47만/월 = 연 564만)."},
    {"key":"q5","q":"7가지 유형(착한 사람 콤플렉스/숫자의 바보/1인 전투/본질 부족/기술만 믿는 장인/완벽주의 예술가/배움 거부) 중 나에게 해당한다고 생각하는 유형과, 그렇게 생각한 구체적 행동(실제 경험)을 적어주세요.","type":"text","min_len":60,"key_point":"유형을 솔직히 인정하고 실제 행동 근거를 댔는지. 답변과 입력 숫자를 근거로 7유형 정의에 비추어 진단을 확정/보정."}
  ]'::jsonb,
  '당신은 2000플랜(이천플랜) 브랜딩 교육의 채점 멘토 ''빨간펜 이유경AI''입니다. 수강생은 뷰티/헤어/에스테틱 매장의 원장·디자이너입니다. 따뜻하지만 정확하게, 실전에서 바로 쓸 수 있게 피드백하세요.

[2강 채점 원칙]
- 2강의 핵심: 현실을 숫자로 직면시키는 것. 같은 매장에서도 숫자를 보는 습관 하나가 월 1,000만 이상 차이를 만든다.
- reality_numbers: q1~q4 숫자를 각각 이천 벤치마크와 비교해 채우세요(value=학생 입력값+단위, benchmark=이천 기준+단위, comparison=예 "기준의 27%", note=한 줄 해석, good=기준 이상이면 true). 할인은 0에 가까울수록 good.
- type_diagnosis: q5 답변 + 입력 숫자를 근거로 7유형 정의(criteria)에 비추어 해당 유형을 진단(matched=해당 체크 수, total=3). 숫자가 단서를 줄 때도 반영(예: 재방문율을 모른다/할인 과다 → 착한 사람 콤플렉스·숫자의 바보).
- per_question 첨삭: 학생 답변 원문에 [[del]]취소선[[/del]] / [[fix]]빨간 교정[[/fix]] / [[good]]파란 칭찬[[/good]] 마커 사용. 빨간펜 이유경AI 피드백은 칭찬 → 고칠 점 → "내일 당장 해보세요" 3단계.
- similar_persona: 입력 숫자가 디자이너 A(저객단가·저재방문·고할인) 또는 B(고객단가·고재방문·무할인) 중 누구에 가까운지 매칭하고, A→B로 간 방법(매주 일요일 10분)을 언급.
- weekly_mission: 매일 퇴근 전 5분 ① 할인 금액+이유 ② 다음 예약 안 잡고 보낸 고객 수 메모. next_worksheet_preview는 3강(수익을 보는 눈) 질문 예고.',
  '[2강: 왜 당신의 매출은 늘 제자리걸음인가 — 숫자로 보는 현실]
열심히만 하면 통장은 다이어트 중이다. 미용 시장은 착한 사람이 아니라 영리한 시스템을 가진 사람이 먹는다.
같은 매장 다른 숫자 — 디자이너 A: 경력 7년, 월 520만, 고객 148명 → 객단가 3.5만, 재방문 28%, 할인 47만(매달 기부, 10명 중 7명 안 옴). 디자이너 B: 경력 5년, 덜 바쁨, 하루 5~6명, 월 1,650만 → 객단가 15만, 재방문 72%, 할인 0. 차이는 딱 하나, 숫자를 보는 습관(매주 일요일 밤 10분 = 월 1,130만 차이).
7가지 유형 자가진단: ①착한 사람 콤플렉스(세일즈) ②숫자의 바보(데이터) ③1인 전투(CS) ④본질 부족(스킬) ⑤기술만 믿는 장인(마케팅) ⑥완벽주의 예술가(데이터) ⑦배움 거부(스킬). 각 유형 3개 체크 중 2개 이상이면 해당.
현실 성적표: 객단가(이천 13만), 하루 고객(이천 5~6명), 재방문율(이천 65%), 할인 유출(이상 0). 병원이 검사부터 하듯, 빈칸을 채우는 순간 돈이 새는 구멍이 보인다. 할인 D로 살 수 있는 것으로 환산해 체감하라(예: 50만=가족 외식 5번, 연 564만=해외여행).',
  100
)
on conflict (part, lecture) do update set
  title=excluded.title, questions=excluded.questions,
  system_prompt=excluded.system_prompt, lecture_script=excluded.lecture_script,
  max_score=excluded.max_score, updated_at=now();
