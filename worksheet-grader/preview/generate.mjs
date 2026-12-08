// 실제 렌더러(workers/src/lib/email.ts → 컴파일됨)로 샘플 이메일 HTML 생성.
// 현재 mock = PART 1 2강(현실 성적표 + 7유형) — 풀버전 데모.
// 사용: npm run preview (root에서)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildEmailHtml } from './build/lib/email.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const user = {
  id: 'u1',
  email: 'iselin@example.com',
  name: '이셀린',
  type: 'individual',
  group_id: null,
  purchased_at: '2026-06-15T00:00:00Z',
  expires_at: '2027-06-15T00:00:00Z',
};

// PART 1 2강 워크시트 (seed_part1_lec1_2.sql 과 동일 구조)
const worksheet = {
  id: 'w2',
  part: 1,
  lecture: 2,
  title: '왜 매출은 제자리걸음인가 — 현실 직면',
  max_score: 100,
  system_prompt: '',
  lecture_script: null,
  questions: [
    { key: 'q1', q: '지난달 객단가를 입력하세요. (월 매출 ÷ 총 고객 수)', type: 'number', unit: '만원', benchmark_key: '객단가' },
    { key: 'q2', q: '지난달 재방문율을 입력하세요. (2회 이상 방문 ÷ 전체 × 100)', type: 'number', unit: '%', benchmark_key: 'revisit_rate' },
    { key: 'q3', q: '하루 평균 고객 수를 입력하세요. (총 고객 수 ÷ 영업일 수)', type: 'number', unit: '명', benchmark_key: 'daily_customers' },
    { key: 'q4', q: '지난달 할인(서비스 포함) 총액을 입력하세요.', type: 'number', unit: '만원', benchmark_key: 'discount_monthly' },
    { key: 'q5', q: '7가지 유형 중 나에게 해당하는 유형과 구체적 행동(실제 경험)을 적어주세요.', type: 'text' },
  ],
};

const feedback = {
  total_score: 64,
  summary:
    '고객 수는 충분해요(하루 6.2명). 문제는 객단가와 재방문이에요. 사람을 더 모으는 게 아니라, 지금 오는 사람의 가치를 높이고 다시 오게 만들어야 합니다. 할인 47만 원과 재방문 28%가 같은 뿌리예요 — 숫자를 안 보고 감으로 일한 결과입니다.',
  reality_numbers: [
    { label: '객단가', value: '3.5만 원', benchmark: '이천 기준 13만 원', comparison: '기준의 27%', note: '시그니처 부재의 전형. 커트 비중이 높을 가능성.', good: false },
    { label: '재방문율', value: '28%', benchmark: '이천 기준 65%', comparison: '소모형 단계', note: '10명 중 7명이 안 옴 → 매달 신규를 새로 구해야 함.', good: false },
    { label: '하루 평균 고객', value: '6.2명', benchmark: '이천 기준 5~6명', comparison: '충분', note: '고객 수는 문제가 아니에요.', good: true },
    { label: '월 할인 유출', value: '47만 원', benchmark: '이상 0원', comparison: '연간 564만 원', note: '해외여행 1번 값을 매년 기부 중.', good: false },
  ],
  type_diagnosis: [
    { code: 'chakhan', name: '착한 사람 콤플렉스형', domain: '세일즈', matched: 3, total: 3, note: '할인을 감으로 해주고 그 금액을 숫자로 확인하지 않았어요.' },
    { code: 'sutja', name: '숫자의 바보형', domain: '데이터', matched: 2, total: 3, note: '재방문율을 처음 계산해봤다는 건 그동안 감으로 일했다는 뜻.' },
  ],
  per_question: [
    {
      key: 'q1',
      answer_marked: '3.5만 원',
      correct_point: '이천 기준 13만 원의 27%. 객단가가 낮은 건 실력이 아니라 시그니처가 없고 커트 비중이 높기 때문이에요.',
      praise: '객단가를 정확한 숫자로 적으신 것부터 출발이 좋아요. 대부분은 이 숫자를 모릅니다.',
      fix: '3.5만 원은 "다 잘하는" 디자이너의 전형적 숫자예요. 잘하면서 단가도 높은 시술 1개(시그니처)가 없다는 신호입니다.',
      actions: ['지난달 시술을 커트·컬러·펌으로 나눠 건수를 세보세요', '그 중 단가가 가장 높은 메뉴를 확인하세요', '그 메뉴를 이번 주 1명에게 먼저 제안해보세요'],
    },
    {
      key: 'q4',
      answer_marked: '47만 원 [[fix]]← 연 564만 원. 이건 친절이 아니라 내 연봉을 깎아 기부하는 거예요.[[/fix]]',
      correct_point: '할인은 친절이 아니라 내 월급 차감. 교안 I 디자이너는 연말에 780만 원을 공짜로 준 셈이었어요.',
      praise: '47만 원을 정확히 아신다는 것 자체가 대단해요.',
      fix: '"단골이니까 빼줬다"는 착한 게 아니에요. 빼주기 전에 가치를 한 문장으로 설명하는 습관으로 바꿔야 해요.',
      actions: ['"빼주세요" 하면 바로 빼지 말고 시술 가치를 한 문장으로 설명', '할인할 때마다 금액+이유 메모', '금요일에 합산 = 이번 주 착한 사람 비용'],
    },
    {
      key: 'q5',
      answer_marked: '저는 [[good]]착한 사람 콤플렉스형 같아요. 단골한테 자꾸 서비스를 더 해주거든요.[[/good]] 근데 [[del]]숫자는 잘 보는 편이에요.[[/del]] [[fix]]← 재방문율을 오늘 처음 계산하셨잖아요. 숫자의 바보형도 함께 해당돼요.[[/fix]]',
      correct_point: '두 유형(착한 사람 콤플렉스 + 숫자의 바보)이 동시에 걸리면 서로를 키웁니다. 할인을 감으로 하고, 그 금액을 숫자로 확인 안 하니까요.',
      praise: '본인을 착한 사람 콤플렉스형이라고 솔직히 인정한 점이 정확해요.',
      fix: '"숫자는 잘 본다"고 하셨는데, 재방문율을 오늘 처음 계산하셨어요. 숫자의 바보형도 인정하고 시작해야 바뀝니다.',
      actions: ['매주 일요일 밤 10분, 객단가·재방문·할인 3개만 기록', '이번 주 할인 건마다 금액 메모', '다음 주에 지난주와 비교'],
    },
  ],
  similar_persona: {
    code: 'designer_a',
    name: '디자이너 A',
    comparison: '객단가 3.5만·재방문 28%·할인 47만으로 교안 디자이너 A와 거의 같아요. A가 B(객단가 15만·재방문 72%)가 된 방법은 단 하나, "매주 일요일 밤 10분" 숫자 점검. 이 10분이 월 1,130만 원 차이를 만들었습니다.',
  },
  recommended_lectures: [
    { part: 1, lecture: 3, title: '수익을 보는 눈 (관점 1~3)', reason: '착한 사람 콤플렉스형이니 "가격의 눈"을 다시 보세요. 할인이 왜 착한 게 아닌지 체감됩니다.' },
    { part: 1, lecture: 7, title: '핵심 지표는 재방문이다', reason: '재방문 28%는 소모형. 70% vs 30%가 1년 뒤 월 624만 원 차이를 만듭니다.' },
  ],
  weekly_mission: {
    title: '매일 퇴근 전 5분, 이 2가지만 메모하세요.',
    items: ['오늘 할인해준 금액과 이유', '오늘 다음 예약 안 잡고 보낸 고객 수'],
    connection: '금요일에 합산하면 "착한 사람 비용"과 "놓친 돈"이 숫자로 보입니다. 3강(수익을 보는 눈)에서 바로 써요.',
  },
  next_worksheet_preview: {
    questions: [
      '나의 하루 중 시술 외 시간(데이터·SNS·고객관리)은 몇 분인가?',
      '지난주 다음 예약 잡고 보낸 고객은 전체의 몇 %인가?',
    ],
  },
};

const html = buildEmailHtml({
  user,
  worksheet,
  attempt: 1,
  feedback,
  clubDone: 2,
  clubTotal: 8,
  remainingAttempts: 2,
});

const out = join(__dirname, 'sample-result.html');
writeFileSync(out, html, 'utf8');
console.log('생성 완료:', out);
