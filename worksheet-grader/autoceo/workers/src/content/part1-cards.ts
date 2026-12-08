// PART 1 — 제2조 대표 판단 5케이스 + 제1조 계산.
// 정답/오답을 표시하지 않는다(첨삭기준서 제0장). "강의 관점"을 병렬 제시할 뿐.
export interface Part1Case {
  id: string; // 'case_01'..'case_05'
  situation: string; // 이메일 태그용 짧은 상황
  prompt: string; // 위젯 표시용 전문
  options: string[]; // 선택지 (case_03은 서술형 → 빈 배열)
  questions?: string[]; // 서술형 문항(case_03)
}

export const PART1_CASES: Part1Case[] = [
  {
    id: 'case_01',
    situation: '신입 아티스트 매출 정체',
    prompt:
      '아티스트 A, 입사 2개월, 매출 200만원. 본인은 "기술이 부족한 것 같아요"라고 해요.\n근데 인스타 팔로워 50명, 고객 카드도 안 써요.\n\n어떻게 할까요?',
    options: ['기술 교육을 시킨다', '기술 말고 다른 걸 먼저 잡아준다'],
  },
  {
    id: 'case_02',
    situation: '고성과 아티스트의 이탈 신호',
    prompt:
      '아티스트 B, 매출 1,800만원. 근데 "너무 힘들어요, 쉬고 싶어요"라고 해요.\n\n어떻게 할까요?',
    options: ['"쉬어"라고 해준다', '다른 말을 해준다'],
  },
  {
    id: 'case_03',
    situation: '사장이 직접 다 하는 매장',
    prompt:
      '매장은 잘 돌아가요. 아티스트 3명이 각 1,500만원.\n근데 대표인 내가 매일 나가서 상담하고 인스타도 직접 올려요.',
    options: [],
    questions: ['뭐가 문제예요?', '6개월 뒤엔 어떻게 될까요?'],
  },
  {
    id: 'case_04',
    situation: '순익 2,500만원 · 세금 vs 2호점',
    prompt:
      '순이익 월 2,500만원. 세무사가 "세금 40% 나옵니다"라고 해요.\n친구는 2호점, 아내는 세금 내라고 해요.\n\n어떻게 할까요?',
    options: ['세금 낸다', '2호점 낸다', '다른 방법이 있다'],
  },
  {
    id: 'case_05',
    situation: '시스템을 거부하는 오디션 지원자',
    prompt:
      '지원자 C. 기술은 괜찮아요. 근데 "제 스타일대로 하고 싶어요" "시스템 많으면 답답해요"라고 해요.\n\n어떻게 할까요?',
    options: ['뽑는다', '안 뽑는다'],
  },
];

// ── 제1조 계산 (PRD 제1조 실시간 계산식) ──
export interface Part1Numbers {
  monthlyRevenue: number; // 만원
  monthlyProfit: number; // 만원
  annualProfit: number; // 만원
  currentHourly: number | null; // 만원/시간
  ownerHourly: number; // 만원/시간 (월순익 ÷ 13)
  multiplier: number | null; // 대표시급 / 현재시급
}
export function computePart1Numbers(a: {
  designerCount: number;
  currentMonthlyIncome: number;
  currentWeeklyHours: number;
}): Part1Numbers {
  const monthlyRevenue = a.designerCount * 2000;
  const monthlyProfit = Math.round(monthlyRevenue * 0.15);
  const annualProfit = monthlyProfit * 12;
  const currentHourly =
    a.currentWeeklyHours > 0 && a.currentMonthlyIncome > 0
      ? a.currentMonthlyIncome / (a.currentWeeklyHours * 4.3)
      : null;
  const ownerHourly = monthlyProfit / 13;
  const multiplier = currentHourly && currentHourly > 0 ? Math.round(ownerHourly / currentHourly) : null;
  return { monthlyRevenue, monthlyProfit, annualProfit, currentHourly, ownerHourly, multiplier };
}
