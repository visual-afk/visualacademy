// PART 6 — STEP2 매칭 진단 4케이스 + STEP4 수익 시뮬 계산.
// 정답/오답을 이메일에 표시하지 않는다(첨삭기준서 §0·1). answer는 내부 채점 근거로만 쓴다.
// 근거 데이터: 첨삭기준서 §3(케이스), §5(계산). CASE04는 정오 판정 없음(방향성만).

export interface Part6Card {
  id: string; // 'case_01'..'case_04'
  situation: string; // 이메일 태그용 짧은 상황
  prompt: string; // 위젯 표시용 전문
  radioLabel: string; // 라디오 질문 (CASE04는 빈 문자열)
  options: string[]; // 라디오 선택지 (CASE04는 빈 배열 = 서술만)
  checkLabel?: string; // 체크박스 질문 (CASE01만)
  checks?: string[]; // 체크박스 선택지 (CASE01만)
  reasonLabel: string; // 서술형 질문
  reasonMax: number; // 서술형 글자 수 제한
  answer: string | null; // 내부 정답 라디오 (CASE04는 null = 정답 없음)
  answerChecks?: string[]; // 내부 정답 체크(핵심 요소, CASE01)
  answerNote: string; // 내부 채점 방향 요약 (강의 근거)
}

export const PART6_CARDS: Part6Card[] = [
  {
    id: 'case_01',
    situation: '닉네임·시그니처 불일치',
    prompt:
      '활동명은 "체리". 프로필 사진은 밝고 러블리한 셀카예요.\n근데 이 디자이너 매출 1위 메뉴는 40대 그레이 커버 컬러예요.\n신규 예약은 20대가 대부분인데, 이 사람들은 컬러를 안 해요.',
    radioLabel: '매칭이 됐나요?',
    options: ['매칭 성공', '매칭 실패'],
    checkLabel: '어디가 어긋났어요? (복수 선택)',
    checks: ['말투', '닉네임', '옷', '얼굴 분위기', '시그니처'],
    reasonLabel: '대표로서 어떻게 고칠 거예요?',
    reasonMax: 60,
    answer: '매칭 실패',
    answerChecks: ['닉네임', '얼굴 분위기', '시그니처'],
    answerNote:
      '핵심은 시그니처(40대 그레이 커버)와 20대 러블리 페르소나가 정반대. 닉네임·얼굴 분위기·시그니처가 정답. 말투·옷 추가 선택은 감점 안 함. 처방은 활동명·프사부터.',
  },
  {
    id: 'case_02',
    situation: '하나만 어긋난 케이스',
    prompt:
      '인스타 프로필, 피드, 캡션 말투가 전부 차분하고 세련됐어요.\n타겟도 딱 맞아요.\n근데 매장 출근복이 후드티에 크록스예요.\n\n고객 후기: "실력은 좋은데 인스타랑 느낌이 좀 달라서 어색했어요"',
    radioLabel: '4요소 중 몇 개가 어긋났어요?',
    options: ['1개', '2개', '3개', '4개'],
    reasonLabel: '하나만 어긋났는데 왜 티가 날까요?',
    reasonMax: 60,
    answer: '1개',
    answerNote:
      '어긋난 건 옷 하나. 디테일 누적(각 20%씩) + 고객은 완성된 상상을 들고 오고 방문은 검증 순간. 하나만 깨져도 전체가 의심됨. 매칭은 만족도 아니라 핏.',
  },
  {
    id: 'case_03',
    situation: '어플 유혹',
    prompt:
      '이 디자이너, 신규 예약은 매장에서 제일 많아요.\n근데 재방률이 30%예요.\n프로필 사진에 얼굴 축소랑 피부 보정이 들어가 있어요.\n\n본인 말: "다들 이 정도는 해요. 저만 안 하면 손해예요."',
    radioLabel: '어떻게 할 거예요?',
    options: ['그냥 둔다', '바로 바꾸게 한다'],
    reasonLabel: '이 사람을 숫자로 설득해보세요',
    reasonMax: 80,
    answer: '바로 바꾸게 한다',
    answerNote:
      '어플 쓰면 예약 100·재방 20, 사실 기반이면 예약 60·재방 50. 실질 단골 2.5배 차이. 예약 숫자는 허수, 재방률이 진짜 매출. 숫자 논리 재현하면 상.',
  },
  {
    id: 'case_04',
    situation: '시그니처가 없는 디자이너',
    prompt:
      '3년차 디자이너예요. 커트도 하고 펌도 하고 컬러도 해요.\n다 평균이에요. 딱히 잘 팔리는 게 없어요.',
    radioLabel: '',
    options: [],
    reasonLabel: '역산할 시그니처가 없어요. 대표로서 먼저 뭘 할 거예요?',
    reasonMax: 80,
    answer: null, // 정오 판정 없음 — 방향성만
    answerNote:
      '역산은 시그니처에서 출발하는데 그게 없음 → 순서가 바뀐다. 대표가 만들어준다: 매출 데이터에서 그나마 비중 높은 걸 골라 예약 배정·교육 투자·콘텐츠 집중. 3개월이면 생김. 디자이너 혼자 못 함.',
  },
];

// ── STEP4 데뷔 수익 시뮬 (PRD STEP4 계산식, 첨삭기준서 §5.1) ──
// 매칭 후 월매출 = 고객수 × (목표재방률 ÷ 현재재방률) × 객단가
export interface Part6Numbers {
  nowMonthly: number; // 지금 월 매출 (원)
  matchedMonthly: number; // 매칭 후 월 매출 (원)
  monthlyDiff: number; // 월 차이 (원)
  yearlyDiff: number; // 1년 차이 (원)
  allApplied: number; // 전체 디자이너 적용 (원)
  targetAdjusted: boolean; // 목표<현재 → 현재+25%p 자동 보정 여부
  usedTargetRevisit: number; // 실제 계산에 쓴 목표 재방률
}
export function computePart6Numbers(s: {
  customers: number | null;
  price: number | null;
  currentRevisit: number | null;
  targetRevisit: number | null;
  totalDesigners: number | null;
}): Part6Numbers {
  const c = Math.max(0, s.customers ?? 0);
  const p = Math.max(0, s.price ?? 0);
  const cur = Math.max(0, s.currentRevisit ?? 0);
  let tgt = Math.max(0, s.targetRevisit ?? 0);
  let targetAdjusted = false;
  // §5.2 현재 재방률 > 목표 재방률 → 목표를 현재+25%p로 자동 보정
  if (cur > 0 && tgt < cur) {
    tgt = Math.min(100, cur + 25);
    targetAdjusted = true;
  }
  const nowMonthly = c * p;
  const matchedMonthly = cur > 0 ? Math.round(c * (tgt / cur) * p) : nowMonthly;
  const monthlyDiff = Math.max(0, matchedMonthly - nowMonthly);
  const yearlyDiff = monthlyDiff * 12;
  const total = Math.max(1, s.totalDesigners ?? 1);
  const allApplied = yearlyDiff * total;
  return { nowMonthly, matchedMonthly, monthlyDiff, yearlyDiff, allApplied, targetAdjusted, usedTargetRevisit: tgt };
}
