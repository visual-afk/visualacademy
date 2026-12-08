// PART 2 — 결재 5장 + 운영 규정 9개 조항 메타 + STEP1 해방 시뮬레이터 계산.
// 정답/오답을 화면·이메일에 노출하지 않는다(첨삭기준서 §0-3, PRD §4-3-5).
// answer 는 내부 판정용(이메일 비포애프터 same 판정) — 정답 문구 자체는 노출 금지.

// ── STEP 3 결재 카드 5장 (첨삭기준서 §3-3, PRD §4-3-3) ──
export interface Part2Card {
  id: number; // 1~5
  label: string; // 결재함 라벨 (긴급/일반/검토/중요)
  situation: string; // 이메일 태그용 짧은 상황
  report: string; // 실장 보고 전문 (위젯 표시)
  options: string[]; // 3지선다 원문 (프론트 choice 값과 일치)
  answer: string; // 정답 옵션 원문 (내부 판정용)
}

export const PART2_CARDS: Part2Card[] = [
  {
    id: 1,
    label: '긴급',
    situation: '급한 고객, 상담카드 생략',
    report:
      '대표님, 신규 고객이 "복구매직 해주세요"라면서 급하다고 하세요. 김 디자이너가 상담카드 없이 바로 시술 들어가려고 합니다. 고객은 30분 뒤 약속이 있다고 서두르시는데, 어떻게 할까요?',
    options: [
      '고객이 급하니까 진행시켜요. 상담카드는 시술 끝나고 쓰게 해요.',
      '시술을 멈춰요. 상담카드 쓰고 이전 시술 이력 확인한 다음에 시작해요.',
      '이전 시술 이력만 구두로 물어보고 진행시켜요. 카드는 나중에 써요.',
    ],
    answer: '시술을 멈춰요. 상담카드 쓰고 이전 시술 이력 확인한 다음에 시작해요.',
  },
  {
    id: 2,
    label: '일반',
    situation: '인턴이 자리에서 인사',
    report:
      '박 인턴이 고객이 들어와도 자리에서 일어나서만 인사해요. 본인은 잘하고 있다고 생각합니다. 어떻게 할까요?',
    options: [
      '그냥 넘어가요. 기분 상할 수 있으니까요.',
      '박 인턴만 따로 불러서 개인 면담을 해요.',
      '다음 조회에서 제1조(문 밖까지 맞이)를 전원에게 공지해요.',
    ],
    answer: '다음 조회에서 제1조(문 밖까지 맞이)를 전원에게 공지해요.',
  },
  {
    id: 3,
    label: '검토',
    situation: '기술 좋은데 6·7·8조 미이행',
    report:
      '기술 좋은 이 디자이너가 다음 약속도, 관리법 카드도, 배웅도 안 해요. 그런데 지금 매출은 제일 잘 나옵니다. 어떻게 할까요?',
    options: [
      '잘하니까 건드리지 않아요. 매출 나오면 됐죠.',
      '지금 피드백해서 6·7·8조를 지키게 해요.',
      '재방률 데이터를 좀 더 본 다음에 판단해요.',
    ],
    answer: '지금 피드백해서 6·7·8조를 지키게 해요.',
  },
  {
    id: 4,
    label: '일반',
    situation: 'CRM 안 보고 제안',
    report:
      '3개월 전 결마지 하신 고객이 다시 왔어요. 디자이너가 CRM을 안 보고 "클리닉 어떠세요?"라고 제안했습니다. 어떻게 볼까요?',
    options: [
      '시술로 이어졌으니 괜찮아요. 결과가 좋잖아요.',
      'CRM을 안 본 게 문제예요. 지난 시술 확인하고 맞춤 제안을 하게 해요.',
      '고객이 물어봤으니 제안 자체는 적절해요.',
    ],
    answer: 'CRM을 안 본 게 문제예요. 지난 시술 확인하고 맞춤 제안을 하게 해요.',
  },
  {
    id: 5,
    label: '중요',
    situation: '세 번째 인턴, 또 직접 교육?',
    report:
      '올해 세 번째 인턴이 들어와요. 지금까지 대표님이 직접 3시간씩 교육하셨어요. 이번에도 그렇게 할까요?',
    options: [
      '이번에도 직접 3시간 교육해요. 사람이 가르쳐야 제대로 배우니까요.',
      '매뉴얼을 주고 읽으라고 해요.',
      '규정을 영상으로 만들고, 테스트 통과하면 현장에 투입해요.',
    ],
    answer: '규정을 영상으로 만들고, 테스트 통과하면 현장에 투입해요.',
  },
];

export function getPart2Card(id: number): Part2Card | undefined {
  return PART2_CARDS.find((c) => c.id === id);
}

// ── STEP 2 운영 규정 9개 조항 메타 (제목·라벨 — 이메일 규정 요약용) ──
// 위젯은 자체 복사본(widget-part2.html)을 갖는다. 여기 값은 이메일 렌더러가 참조.
export interface Part2ArticleMeta {
  article: number; // 1~9
  title: string; // 조항명
}

export const PART2_ARTICLES: Part2ArticleMeta[] = [
  { article: 1, title: '입점 응대' },
  { article: 2, title: '상담카드 작성' },
  { article: 3, title: '시각화 상담' },
  { article: 4, title: '코스 제안' },
  { article: 5, title: '시술 중 응대' },
  { article: 6, title: '재방 약속' },
  { article: 7, title: '관리법 카드' },
  { article: 8, title: '퇴점 응대' },
  { article: 9, title: '퇴점 후 연락' },
];

export function articleTitle(article: number): string {
  return PART2_ARTICLES.find((a) => a.article === article)?.title ?? `제${article}조`;
}

// ── STEP 1 해방 시뮬레이터 계산 (PRD §4-1-2) ──
const NEW_HIRES: Record<string, number> = {
  '2명 이하': 2,
  '3~5명': 4,
  '6~9명': 7,
  '10명 이상': 12,
};
const INCIDENTS: Record<string, number> = {
  '거의 없어요': 6,
  '월 1~2번': 18,
  '주 1번': 52,
  '주 2번 이상': 104,
};
const SIZE_FACTOR: Record<string, number> = {
  '디자이너 2~3명': 0.5,
  '4~5명': 1.0,
  '6명 이상': 1.5,
  '아직 오픈 전': 1.0,
};

export interface Part2Step1Input {
  salonSize: string;
  annualNewHires: string;
  incidentFrequency: string;
  targetStores: number; // 1~10
}

export interface Part2Numbers {
  hoursBefore: number; // 매뉴얼 없을 때 연간 시간
  hoursAfter: number; // 규정 시행 후 연간 시간
  hoursSaved: number; // 되찾는 시간
  daysSaved: number; // 8시간 환산 일수
  newStoresPerYear: number; // 1년에 더 열 수 있는 매장 수
  reachableStores: number; // 3년 후 도달 매장 수 (목표·상한 반영)
  annualProfit: number; // 만원 (도달매장수 × 2000 × 12)
  under300: boolean; // 해방 시간이 300 미만 → 확장 문구 전환
  isPreOpen: boolean; // 아직 오픈 전
}

export function computePart2Numbers(s: Part2Step1Input): Part2Numbers {
  const hire = NEW_HIRES[s.annualNewHires] ?? 0;
  const inc = INCIDENTS[s.incidentFrequency] ?? 0;
  const size = SIZE_FACTOR[s.salonSize] ?? 1.0;
  const target = Math.max(1, Math.min(10, Math.round(s.targetStores || 1)));

  const before = hire * 3 + inc * 0.5 + size * 52 * 2;
  const after = hire * 0.2 + inc * 0.1 * 0.3 + size * 52 * 0.3;

  const hoursBefore = Math.round(before);
  const hoursAfter = Math.round(after);
  const hoursSaved = Math.max(0, Math.round(before - after));
  const daysSaved = Math.round(hoursSaved / 8);

  const newStoresPerYear = Math.floor(hoursSaved / 300);
  const under300 = hoursSaved < 300;
  // 해방 시간이 300 미만이면 도달 매장 수를 2로 고정(엣지 케이스)
  const raw = under300 ? 2 : 1 + newStoresPerYear * 3;
  const reachableStores = Math.min(raw, target, 10);
  const annualProfit = reachableStores * 2000 * 12;

  return {
    hoursBefore,
    hoursAfter,
    hoursSaved,
    daysSaved,
    newStoresPerYear,
    reachableStores,
    annualProfit,
    under300,
    isPreOpen: s.salonSize === '아직 오픈 전',
  };
}
