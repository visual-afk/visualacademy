// PART 9 — 100일 전속계약서. 판단 시험 5케이스 + 미꾸라지 5종 + 몸값 시뮬레이터 계산.
// answer 는 내부 판정용(이메일 비포애프터 same 판정, userContent 정답 대조).
// 미꾸라지는 부정 단정 금지 — 진단 근거를 관찰로 끌어올리는 용도(첨삭기준서 §3).

// ── STEP 3 판단 시험 5케이스 (첨삭기준서 §5, PRD §5.3) ──
export interface Part9Case {
  id: string; // 'case_01'..'case_05'
  no: string; // 'CASE 01'
  situation: string; // 이메일 태그용 짧은 상황
  title: string; // 주제
  prompt: string; // 위젯 표시용 전문
  options: string[]; // 선택지 원문 (프론트 choice 값과 일치)
  answer: string; // 정답 옵션 원문 (내부 판정용)
  concepts: string[]; // 근거에 담겨야 할 핵심 개념 키워드 (내부 첨삭용)
  chapter: string; // 재시청 챕터 (오답 시 안내)
}

export const PART9_CASES: Part9Case[] = [
  {
    id: 'case_01',
    no: 'CASE 01',
    situation: '진단 타이밍',
    title: '진단 타이밍',
    prompt:
      '신입 6주차예요. 성실해 보이는데 매출이 안 올라요.\n이제야 미꾸라지 진단을 해보려고 합니다.\n\n지금 진단하는 게 맞을까요?',
    options: ['지금이라도 진단한다', '진단해도 정확하지 않다'],
    answer: '진단해도 정확하지 않다',
    concepts: ['2주', '연기', '개입 타이밍', '30일', '50일', '80일'],
    chapter: '9-2, 9-8',
  },
  {
    id: 'case_02',
    no: 'CASE 02',
    situation: '채용 판단',
    title: '채용 판단',
    prompt:
      '기술은 최상위 지원자예요. 그런데 면접에서 이렇게 말해요.\n"아침은 좀 약해요" / "다 부모님 탓이죠" / 핸드폰은 못 보여준대요 / 돈부터 물어봐요.\n\n채용할까요?',
    options: ['채용한다', '채용하지 않는다'],
    answer: '채용하지 않는다',
    concepts: ['부모 탓', '핸드폰 거부', '돈부터', '3개', '세 개', '기술', '연못'],
    chapter: '9-2',
  },
  {
    id: 'case_03',
    no: 'CASE 03',
    situation: '관계 개입 수위',
    title: '관계 개입 수위',
    prompt:
      '40일차예요. 여자친구랑 매일 싸운대요.\n아티스트가 "어떻게 해야 돼요?"라고 물어봐요.\n\n어떻게 할까요?',
    options: ['정리하라고 말해준다', '"네가 판단해." 하고 질문 세 개를 던진다', '관여하지 않는다'],
    answer: '"네가 판단해." 하고 질문 세 개를 던진다',
    concepts: ['질문만', '결정은 본인', '원장 탓', '거리 조정', '첫 고비', 'SOS'],
    chapter: '9-4',
  },
  {
    id: 'case_04',
    no: 'CASE 04',
    situation: '챌린지 룰 운영',
    title: '챌린지 룰 운영',
    prompt:
      '70일차예요. 가장 열심히 하던 아티스트가 아버지 입원으로 인증을 3회 못 했어요.\n사정이 정말 딱해요.\n\n어떻게 할까요?',
    options: ['사정을 봐서 예외를 인정한다', '룰대로 몰수한다'],
    answer: '룰대로 몰수한다',
    concepts: ['시작 전 룰', '예외', '전원', '연쇄', '다른 보상', '우선권'],
    chapter: '9-7',
  },
  {
    id: 'case_05',
    no: 'CASE 05',
    situation: '손절 판단',
    title: '손절 판단',
    prompt:
      '60일차예요. 부정 발언이 반복되고 인증샷도 한 번 조작했어요.\n지명 고객이 있어서 매출은 아까워요. 그런데 나머지 4명 분위기가 이상해요.\n\n어떻게 할까요?',
    options: ['지명 고객이 있으니 데리고 간다', '지금 즉시 보낸다', '경고 후 개선 없으면 분리한다'],
    answer: '경고 후 개선 없으면 분리한다',
    concepts: ['1차 경고', '2차 아웃', '공개 경고', '전염', '팀 분위기', '거짓말'],
    chapter: '9-8',
  },
];

// ── STEP 1 미꾸라지 5종 진단 (첨삭기준서 §2.2) ──
// 부정 단정 금지 — 관찰된 행동을 근거로 진단하도록 돕는 체크포인트.
export interface Mikkuraji {
  id: string; // 나태/부정/회피/또래/미디어 (state key)
  name: string;
  symptom: string; // 증상
  phrase: string; // 대표적 말버릇
  checkPoint: string; // 관찰 체크포인트
}

export const PART9_MIKKURAJI: Mikkuraji[] = [
  { id: '나태', name: '나태', symptom: '아침에 못 일어나고 퇴근만 기다려요', phrase: '"피곤해요"', checkPoint: '아침 루틴이 있는지 봐요' },
  { id: '부정', name: '부정', symptom: '시작 전부터 포기해요', phrase: '"해봤자 안 돼요"', checkPoint: '긍정 문장이 하루 5회 이하인지 봐요' },
  { id: '회피', name: '회피', symptom: '연락이 두절되고 교육에 결석해요', phrase: '"못 가요"', checkPoint: '주말에도 연락되는지 봐요' },
  { id: '또래', name: '또래', symptom: '친구 기준으로 판단해요', phrase: '"친구들이 그러는데"', checkPoint: '친구 얘기할 때 눈이 반짝이는지 봐요' },
  { id: '미디어', name: '미디어', symptom: '핸드폰을 6시간 이상 봐요', phrase: '(말이 거의 없어요)', checkPoint: '스크린타임 숫자를 봐요' },
];

// ── STEP 2 몸값 시뮬레이터 계산 (PRD §5.2) ──
// 종합 배수 = 아우라 1.3 × 재방 1.2 × 마케팅 1.15 ≈ 1.79
// ⚠️ 계수 미확정(PRD 오픈이슈 #1). 현재 1.79 사용.
export const PART9_COEF = { aura: 1.3, revisit: 1.2, marketing: 1.15 } as const;
export const PART9_MULTIPLIER = 1.79;

export interface Part9Numbers {
  currentRevenue: number; // 만원
  projectedRevenue: number; // 100일 완주 시 예상 월매출 (만원)
  increase: number; // 월 증가분 (만원)
  annualContribution: number; // 이 아티스트 1명의 연 기여 (만원)
  allNewcomers: number; // 신입 전원 완주 시 연 기여 (만원)
}

export function computePart9Numbers(s: {
  currentRevenue: number | null | undefined;
  profitShareRate: number | null | undefined;
  newcomerCount: number | null | undefined;
}): Part9Numbers {
  const current = Math.max(0, Math.round(s.currentRevenue ?? 0));
  const rate = Math.max(0, Math.min(100, s.profitShareRate ?? 0)) / 100;
  const count = Math.max(0, Math.round(s.newcomerCount ?? 0));
  const projected = Math.round(current * PART9_MULTIPLIER);
  const increase = projected - current;
  const annualContribution = Math.round(increase * 12 * rate);
  const allNewcomers = annualContribution * count;
  return { currentRevenue: current, projectedRevenue: projected, increase, annualContribution, allNewcomers };
}
