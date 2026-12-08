// PART 3 CS — 결재 판단 카드 8장 + CS 등급/시뮬 계산.
// 카드 정답(answer)은 첨삭기준서 §10 정답 대조표 기준(내부 판정용). 화면에는 노출 금지(PRD 4-3).
// 등급/시뮬 계산식은 PRD STEP1·STEP2 로직 그대로.

// ── 결재 카드 ──
export interface Part3Card {
  id: number; // 1~8
  situation: string; // 이메일 "상황" 라벨(짧게)
  prompt: string; // 위젯 표시용 실장 보고 대사(경어)
  options: string[]; // 선택지 3개(라디오). 프론트 choice 값과 일치
  answer: string; // 정답 선택지 원문(내부 판정용)
  type: string; // §10 유형 라벨
}

export const PART3_CARDS: Part3Card[] = [
  {
    id: 1,
    situation: '클레임 없는데 재방이 안 돌아요',
    prompt:
      '대표님, 지은 디자이너요. 기술도 좋고 인사도 잘하고 메뉴 설명도 꼼꼼해요.\n근데 3개월째 재방율이 38%예요. 클레임은 한 건도 없었어요.\n\n어떻게 할까요?',
    options: ['기술 교육을 더 시킨다', '3층, 친분 영역을 교육한다', '상담 스크립트를 다시 짜준다'],
    answer: '3층, 친분 영역을 교육한다',
    type: '3층 진단',
  },
  {
    id: 2,
    situation: '재방은 잘 붙는데 객단가가 낮아요',
    prompt:
      '대표님, 신입 수현이요. 고객이 좋아하고 단골도 빨리 붙어요. 재방율이 55%나 돼요.\n근데 객단가가 5만원이에요. 다른 디자이너는 12만원인데요.\n\n어떻게 할까요?',
    options: ['2층, 상담과 세일즈를 교육한다', '그대로 두고 고객 수를 늘린다', '1층 기본 시스템부터 점검한다'],
    answer: '2층, 상담과 세일즈를 교육한다',
    type: '2층 진단',
  },
  {
    id: 3,
    situation: '볼륨매직 후 모끝 손상 · 환불 요구',
    prompt:
      '대표님, 볼륨매직 하고 모끝이 손상됐다는 고객이요. 디자이너는 레시피대로 했다고 해요.\n고객은 환불을 요구하고 있어요.\n\n어떻게 할까요?',
    options: [
      '상담카드 기록·모발과학 원리 준수·실수 여부를 먼저 확인한다',
      '기술 교육을 시킨다',
      '일단 환불해주고 넘어간다',
    ],
    answer: '상담카드 기록·모발과학 원리 준수·실수 여부를 먼저 확인한다',
    type: 'B유형',
  },
  {
    id: 4,
    situation: '성격 다른 두 건이 같은 날 접수',
    prompt:
      '대표님, 두 건이 같이 올라왔어요.\n하나는 커트 길이가 짧다는 아쉬움이고요.\n다른 하나는 세 번 왔던 단골이 예약을 안 하고 나중에 하겠다고만 해요.\n\n어떻게 할까요?',
    options: [
      '두 건 다 기술 교육으로 처리한다',
      '앞 건은 기술 교육, 뒤 건은 세일즈·CS 교육으로 나눠서 처리한다',
      '뒤 건은 클레임이 아니니 넘어간다',
    ],
    answer: '앞 건은 기술 교육, 뒤 건은 세일즈·CS 교육으로 나눠서 처리한다',
    type: 'A·C 구분',
  },
  {
    id: 5,
    situation: '신규는 꾸준한데 재방율 22%',
    prompt:
      '대표님, 민아 디자이너요. 신규 고객이 월 30명씩 꾸준히 들어와요.\n근데 재방율이 22%예요. 다른 디자이너는 45%인데요. 6개월간 클레임은 제로예요.\n\n어떻게 할까요?',
    options: ['마케팅을 더 밀어준다', '클레임이 없으니 문제없다고 본다', '재방율 문제로 보고 CS·세일즈 교육을 시킨다'],
    answer: '재방율 문제로 보고 CS·세일즈 교육을 시킨다',
    type: 'C유형',
  },
  {
    id: 6,
    situation: '같은 클레임 반복 · 담당은 제각각',
    prompt:
      '대표님, 이번 달에 같은 클레임이 세 번 왔어요. 전부 펌이 원하던 모양이 아니라는 내용이에요.\n담당 디자이너는 세 명 다 달라요. 지난달에도 두 건 있었어요.\n\n어떻게 할까요?',
    options: ['세 명을 각각 불러서 개별 피드백한다', 'CS 교육 시스템에 문제가 있는지 점검한다', '상담카드 양식을 바꾼다'],
    answer: 'CS 교육 시스템에 문제가 있는지 점검한다',
    type: '시스템',
  },
  {
    id: 7,
    situation: '환불은 했는데 감정이 안 풀려요',
    prompt:
      '대표님, 모발 손상 건이요. 고객이 다시 와서 화가 나 있어요. 환불은 이미 해줬어요.\n마무리를 어떻게 할까요?',
    options: [
      '환불했으니 마무리한다',
      '선물과 혜택을 함께 제공하고, 시술 전 모발진단을 의무화한다',
      '디자이너에게 환불액을 부담시킨다',
    ],
    answer: '선물과 혜택을 함께 제공하고, 시술 전 모발진단을 의무화한다',
    type: '대응 수위',
  },
  {
    id: 8,
    situation: '테스트 앞두고 부담스러워해요',
    prompt:
      '대표님, CS 인강 돌렸고 롤플레이도 한 번 했어요. 이제 테스트를 보려는데요.\n몇 명이 부담스러워하면서 떨어지면 어떻게 되냐고 물어요.\n\n어떻게 할까요?',
    options: [
      '합격 기준을 정하고 통과 못 하면 현장 투입을 미룬다',
      '테스트를 생략하고 롤플레이만 반복한다',
      '테스트는 진단이라고 설명하고 결과로 피드백만 준다',
    ],
    answer: '테스트는 진단이라고 설명하고 결과로 피드백만 준다',
    type: '교육 운영',
  },
];

export function getPart3Card(id: number): Part3Card | undefined {
  return PART3_CARDS.find((c) => c.id === id);
}

// STEP4 교육 상태 → 이번 달 권장 과제(첨삭기준서 §7-1 / PRD STEP4 자동 추천)
export const PART3_EDUCATION_RECOMMEND: Record<string, string> = {
  '아무것도 없음': 'CS 가이드북 초안',
  '인강만 있음': '롤플레이 교육 1회',
  '인강+롤플레이': '테스트 문제 + 피드백 시트',
  '테스트까지 있음': '주간 점검 루틴 세팅',
};

// ── CS 등급 / 시뮬레이션 계산 (PRD STEP1·STEP2) ──
export type Grade = 'S' | 'A' | 'B' | 'C';
export type FloorStatus = '확보' | '불안' | '없음';
export type StorePattern = '1층 붕괴형' | '2층 공백형' | '3층 공백형' | '안정형' | '편차형';

export interface Part3ArtistInput {
  name: string;
  currentRevenue: number; // 만원 (사용자 입력)
  floor1: number; // 0~4 (잘함2/보통1/못함0 × 2항목)
  floor2: number; // 0~4
  floor3: number; // 0~4
  targetGrade?: Grade; // STEP2 목표(미지정 시 현재 등급)
}

export interface Part3ArtistComputed {
  name: string;
  currentRevenue: number;
  floor1: number;
  floor2: number;
  floor3: number;
  floor1Status: FloorStatus;
  floor2Status: FloorStatus;
  floor3Status: FloorStatus;
  grade: Grade; // 현재 등급
  gradeLabel: string; // "2층까지" 형태(정성 표현)
  targetGrade: Grade;
  currentByFormula: number; // 만원 (현재 등급 기준 공식 매출)
  projectedRevenue: number; // 만원 (목표 등급 기준)
  uplift: number; // 만원 (목표 - 현재 등급 공식 증가분, 0 이상)
}

export interface Part3Numbers {
  artists: Part3ArtistComputed[];
  gradeDistribution: Record<Grade, number>;
  pattern: StorePattern;
  currentTotal: number; // 만원 (사용자 입력 합)
  projectedTotal: number; // 만원 (목표 등급 공식 합)
  revenueDelta: number; // 만원 (목표 - 현재, 0 이상)
  projectedProfit: number; // 만원 (목표 매출 × 0.20)
  exceeds2000: boolean; // 목표 월순익 > 2000
  avgTicket: number; // 만원
  targetPeriod: string;
}

const GRADE_ORDER: Grade[] = ['C', 'B', 'A', 'S'];
const REVISIT_RATE: Record<Grade, number> = { C: 20, B: 35, A: 45, S: 65 }; // %
const TICKET_COEF: Record<Grade, number> = { C: 0.6, B: 0.6, A: 1.0, S: 1.0 };
const GRADE_LABEL: Record<Grade, string> = { C: '1층이 흔들려요', B: '1층까지', A: '2층까지', S: '3층까지' };

export function floorStatus(score: number): FloorStatus {
  if (score >= 3) return '확보';
  if (score >= 1) return '불안';
  return '없음';
}

// 등급 판정: 1층부터 순서대로 확보된 층까지 (PRD STEP1)
export function computeGrade(f1: number, f2: number, f3: number): Grade {
  if (f1 < 3) return 'C'; // 1층 불안/없음
  if (f2 < 3) return 'B'; // 1층만 확보
  if (f3 < 3) return 'A'; // 2층까지
  return 'S'; // 3층까지
}

// 등급별 아티스트 예상 월매출 (만원) = 객단가 × 계수 × 하루 고객수 × 20일, 하루 고객수 = 3 × (재방율 ÷ 45%)
export function projectedByGrade(grade: Grade, avgTicket: number): number {
  const daily = 3 * (REVISIT_RATE[grade] / 45);
  return Math.round(avgTicket * TICKET_COEF[grade] * daily * 20);
}

function higherGrade(a: Grade, b: Grade): Grade {
  return GRADE_ORDER.indexOf(a) >= GRADE_ORDER.indexOf(b) ? a : b;
}

export function computePart3Numbers(
  artists: Part3ArtistInput[],
  avgTicket: number,
  targetPeriod: string,
): Part3Numbers {
  const dist: Record<Grade, number> = { S: 0, A: 0, B: 0, C: 0 };
  const computed: Part3ArtistComputed[] = artists.map((a) => {
    const grade = computeGrade(a.floor1, a.floor2, a.floor3);
    dist[grade] += 1;
    // 목표는 현재 등급 이상만 허용
    const targetGrade = a.targetGrade ? higherGrade(a.targetGrade, grade) : grade;
    const currentByFormula = projectedByGrade(grade, avgTicket);
    const projectedRevenue = projectedByGrade(targetGrade, avgTicket);
    return {
      name: a.name,
      currentRevenue: a.currentRevenue,
      floor1: a.floor1,
      floor2: a.floor2,
      floor3: a.floor3,
      floor1Status: floorStatus(a.floor1),
      floor2Status: floorStatus(a.floor2),
      floor3Status: floorStatus(a.floor3),
      grade,
      gradeLabel: GRADE_LABEL[grade],
      targetGrade,
      currentByFormula,
      projectedRevenue,
      uplift: Math.max(0, projectedRevenue - currentByFormula),
    };
  });

  const n = artists.length || 1;
  const half = n / 2;
  let pattern: StorePattern;
  if (dist.C >= half) pattern = '1층 붕괴형';
  else if (dist.B >= half) pattern = '2층 공백형';
  else if (dist.A >= half) pattern = '3층 공백형';
  else if (dist.S >= half) pattern = '안정형';
  else pattern = '편차형';

  const currentTotal = computed.reduce((s, a) => s + (a.currentRevenue || 0), 0);
  const projectedTotal = computed.reduce((s, a) => s + a.projectedRevenue, 0);
  const revenueDelta = Math.max(0, projectedTotal - currentTotal);
  const projectedProfit = Math.round(projectedTotal * 0.2);

  return {
    artists: computed,
    gradeDistribution: dist,
    pattern,
    currentTotal,
    projectedTotal,
    revenueDelta,
    projectedProfit,
    exceeds2000: projectedProfit > 2000,
    avgTicket,
    targetPeriod,
  };
}
