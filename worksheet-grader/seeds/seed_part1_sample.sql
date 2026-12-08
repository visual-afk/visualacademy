-- =====================================================================
-- 파트1-1강 풀버전 테스트 시드 (스키마 8표 기준)
-- schema.sql 실행 후, Phase 1 테스트용으로 이 파일을 실행하면
-- 파트1-1강이 "풀버전"으로 채점 가능해진다.
-- 실제 콘텐츠는 templates/ CSV(유경팀 작성)로 교체한다.
-- =====================================================================

-- ① 벤치마크 (3_benchmarks.csv)
insert into benchmarks (metric_key, label, ideal_value, unit, note) values
  ('객단가', '객단가', 13, '만원', '이천 기준 13만원. 3.5만원이면 기준의 27%.'),
  ('revisit_rate', '재방문율', 65, '%', '이천 기준 65%. 28%면 소모형 단계.'),
  ('discount_monthly', '월 할인 유출', 0, '만원', '이상 0원. 할인은 내 월급 차감.')
on conflict (metric_key) do update set
  label = excluded.label, ideal_value = excluded.ideal_value, unit = excluded.unit, note = excluded.note;

-- ② 유형 (4_types.csv)
insert into types (code, name, domain, criteria, description) values
  ('chakhan', '착한 사람 콤플렉스형', '세일즈',
   '["가격을 먼저 낮춘다","할인을 감으로 해준다","비싸게 느껴지실 수도 라고 말한다"]'::jsonb,
   '할인을 친절로 착각. 스스로 가치를 깎아 객단가가 낮음.'),
  ('sutja', '숫자의 바보형', '데이터',
   '["재방문율을 모른다","할인 총액을 모른다","객단가를 정확히 모른다"]'::jsonb,
   '핵심 지표를 숫자로 보지 않는 유형.'),
  ('signature_none', '시그니처 부재형', '브랜딩',
   '["커트·컬러·펌 다 한다","전문 시술을 한 문장으로 말 못한다","3초 안에 전문성이 안 느껴진다"]'::jsonb,
   '다 하면 아무것도 아닌 유형. 객단가 낮은 근본 원인.')
on conflict (code) do update set
  name = excluded.name, domain = excluded.domain, criteria = excluded.criteria, description = excluded.description;

-- ③ 인물 (5a_personas.csv)
insert into personas (code, name, stats, story) values
  ('designer_a', '디자이너 A', '{"객단가":"3.5만","재방문":"28%","할인":"47만/월","경력":"7년"}'::jsonb,
   '시그니처가 없어 왜 이 사람에게 가야 하는지 이유가 없는 상태.'),
  ('designer_b', '디자이너 B', '{"객단가":"15만","재방문":"72%","할인":"0원","월매출":"1650만"}'::jsonb,
   '시그니처 1개 + 매주 일요일 10분 숫자 점검이 월 1130만 차이를 만듦.')
on conflict (code) do update set name = excluded.name, stats = excluded.stats, story = excluded.story;

-- ④ 강의 카탈로그 (5b_lectures.csv)
insert into lectures (part, lecture, title, topic_tags, summary) values
  (1, 1, '브랜드의 시작 — 나는 누구에게 무엇을 파는가', '["브랜딩","시그니처","타겟"]'::jsonb,
   '팔로워가 아니라 시그니처 1개가 예약을 만든다.'),
  (1, 2, '시그니처 찾기', '["브랜딩","시그니처"]'::jsonb, '잘하면서+단가 높은 시술 1개를 찾는다.'),
  (1, 3, '수익을 보는 눈', '["세일즈","가격","고객가치"]'::jsonb, '할인이 왜 착한 게 아닌지, 고객 1명이 왜 450만원인지.'),
  (1, 7, '핵심 지표는 재방문이다', '["리텐션","재방문","지표"]'::jsonb, '재방문 70% vs 30%가 월 624만원 차이.')
on conflict (part, lecture) do update set
  title = excluded.title, topic_tags = excluded.topic_tags, summary = excluded.summary;

-- ⑤ 워크시트 (1_worksheets.csv + 2_scripts.csv 결합)
insert into worksheets (part, lecture, title, questions, system_prompt, lecture_script, max_score)
values (
  1, 1, '브랜드의 시작 — 나는 누구에게 무엇을 파는가',
  '[
    {"key":"q1","q":"디자이너 A와 B, 둘의 차이가 왜 생겼다고 생각하나요?","type":"text","key_point":"실력 차이가 아니라 시그니처 1개의 유무. 둘 다 경력 3년 동일.","min_len":60},
    {"key":"q2","q":"나는 지금 6단계 중 몇 단계인가요? 막힌 이유는?","type":"text","key_point":"단계 특정 + 다 한다=아무것도 아니다 인지 + 객단가 연결.","min_len":60},
    {"key":"q3","q":"지난달 할인으로 얼마를 빼줬나요?","type":"number","unit":"만원","benchmark_key":"discount_monthly","key_point":"숫자 정확히 + 서비스=월급 차감 인지 + 연간 환산.","min_len":0},
    {"key":"q4","q":"재방문율은? (2회 이상 방문 비율)","type":"number","unit":"%","benchmark_key":"revisit_rate","key_point":"재방문율 계산 + 다음 예약 안 잡는 원인.","min_len":0}
  ]'::jsonb,
  '당신은 2000플랜 브랜딩 교육의 채점 멘토 ''유경''입니다. 수강생은 매장(뷰티/헤어/에스테틱) 원장·디자이너입니다. 따뜻하지만 정확하게, 실전에서 바로 쓸 수 있게 피드백하세요. 추상적·공급자 중심 답변은 낮게, 타겟·페인포인트·해결책이 구체적이면 높게. 문항별로 칭찬 1개 + 고칠 점 1개. 유경 피드백은 칭찬→고칠점→내일 당장 3단계.',
  '(파트1 1강 대본을 여기 넣으세요. 유경 대표 말투·근거가 많을수록 좋습니다.)',
  100
)
on conflict (part, lecture) do update set
  title = excluded.title, questions = excluded.questions,
  system_prompt = excluded.system_prompt, lecture_script = excluded.lecture_script,
  max_score = excluded.max_score, updated_at = now();
