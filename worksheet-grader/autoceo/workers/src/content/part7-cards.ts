// PART 7 — VS-100 「100일 챌린지 계약서」 판단 5케이스 + 성장 시뮬레이터 계산.
// 정답/오답을 수강생에게 표시하지 않는다(첨삭기준서 제0장). 정답 방향·오답 신호는
// AI(userContent)에만 내부 참고로 넘긴다. 이메일/위젯에는 노출하지 않는다.

export interface Part7Case {
  id: string; // 'case_01'..'case_05'
  situation: string; // 이메일 태그용 짧은 상황
  prompt: string; // 위젯 표시용 전문
  options: string[]; // 선택지 (case_03·05 서술형 → 빈 배열)
  correctDirection: string; // 정답 방향 (AI 내부 참고, 비노출)
  wrongSignal: string; // 오답 신호 (AI 내부 참고, 비노출)
}

export const PART7_CASES: Part7Case[] = [
  {
    id: 'case_01',
    situation: '계획표 승인',
    prompt:
      '인턴이 100일 계획표를 짜 왔어요. 인스타 매일 3개, 책 하루 50장, 새벽 5시 기상.\n딱 봐도 2주 안에 무너질 것 같아요.\n\n어떻게 할까요?',
    options: ['그대로 승인한다', '같이 줄인다', '내가 다시 짜준다'],
    correctDirection:
      '「같이 줄인다」. 계획표는 본인이 짠다는 원칙은 지키되, 미팅으로 함께 현실화한다. 미팅 조정은 원칙 위반이 아니라 원칙 그 자체.',
    wrongSignal:
      '「내가 다시 짜준다」는 본인 결정 원칙 위배(대표 것이 되어 100일 전 포기). 「그대로 승인」은 무리한 계획 방치. 근거가 "무리니까요" 수준이면 아쉬움.',
  },
  {
    id: 'case_02',
    situation: '매출 하락 진단',
    prompt:
      '2년차 디자이너가 월매출 1,200만원에서 500만원으로 떨어졌어요.\n본인은 "왜 이런지 모르겠어요" 해요.\n계획표를 짜기 전에 가장 먼저 할 일은?',
    options: ['바로 계획표 짜기', '데이터로 무너진 지점 찾기', '일단 쉬게 하기'],
    correctDirection:
      '「데이터로 무너진 지점 찾기」. 본인 진술을 그대로 믿지 말고 인스타 업로드 빈도·CCTV·CS 체크리스트·재방률·예약률 등 데이터로 원인을 먼저 찾는다.',
    wrongSignal:
      '「바로 계획표 짜기」·「일단 쉬게 하기」는 원인을 모른 채 움직여 오답. 데이터 소스를 하나도 구체적으로 안 짚고 "데이터 봐야 하니까" 수준이면 아쉬움.',
  },
  {
    id: 'case_03',
    situation: '대사 쓰기(숫자 필수)',
    prompt:
      '신입이 여자친구와 통화를 너무 많이 해요. 뭐라고 말할 건가요?\n그대로 대사를 쓰세요.',
    options: [], // 서술형 대사
    correctDirection:
      '핵심 원칙: 「하지 말 것」에는 반드시 숫자를 붙인다. 통과 필수 조건은 답변에 숫자 포함(10분·저녁 8시 이후 등). 스탑워치 등 실행 도구·기간 한정("100일만")·본인 동의 유도가 있으면 더 좋음. 예: "여자친구 전화 10분 미만으로. 스탑워치 켜고 넘으면 끊어."',
    wrongSignal:
      '숫자 없음("적당히", "좀 줄여", "너무 많이 하지 마", "필요할 때만")이면 재작성 요청 대상. 대사가 아니라 설명문("숫자를 넣어 말한다")이면 통과하되 대사로 써달라 안내.',
  },
  {
    id: 'case_04',
    situation: '에이스 설계(비중)',
    prompt:
      '에이스가 "팔로워 5만 찍고 싶어요" 해요.\n이 애 계획표는 신입과 뭐가 달라야 하나요?\n하지 말 것 비중과 해야 할 것 비중을 정하고, 근거를 적어주세요.',
    options: [], // 비중 2개(합 100) + 근거 서술
    correctDirection:
      '핵심: 신입은 빼기, 에이스는 더하기. 에이스는 나쁜 버릇이 없으니 「하지 말 것」은 줄이고 「해야 할 것」을 공격적으로 배치. 해야 할 것 비중 80% 이상이 정확. 근거에 빼기/더하기 개념·구체 항목(인스타 매일, 릴스 주 2회)·선입금 상향이 있으면 가점.',
    wrongSignal:
      '해야 할 것 60~79%는 방향은 맞지만 소극적, 50% 내외는 신입 계획표와 차이 없음, 50% 미만은 방향이 반대. 비중 두 개의 합은 항상 100(입력 단계에서 강제).',
  },
  {
    id: 'case_05',
    situation: '중간 개입',
    prompt:
      '100일 챌린지 40일째. 아티스트가 계획표를 2번 어겼어요.\n몰수 기준(3번)에는 아직 도달하지 않았어요.\n당신은 뭘 하나요?',
    options: [], // 열린 서술형(판단 + 근거)
    correctDirection:
      '정해진 정답이 없는 열린 문항. 선입금의 목적은 돈을 뺏는 게 아니라 "안 지켜도 아무 일 없는 상태"를 깨서 완주시키는 것. 몰수 전에 개입해 3번째를 막거나, 왜 어겼는지 대화로 원인 파악, 계획표가 무리였는지 점검하는 방향이면 좋음.',
    wrongSignal:
      '3번째까지 그냥 기다림·규칙을 바꿔서 봐줌은 아쉬움(장치 효력 약화). 2번에서 바로 몰수는 약속한 기준을 대표가 먼저 어긴 것이라 오답.',
  },
];

// ── STEP 2 성장 시뮬레이터 계산 (PRD STEP2) ──
export interface Part7Projection {
  followers: { now: number | null; d100: number | null; y1: number | null; y2: number | null };
  revenue: { now: number | null; d100: number | null; y1: number | null; y2: number | null };
}
export interface Part7Lineup {
  count: number; // 채운 라인업 인원
  monthlyRevenue: number; // 만원 = 인원 × 2000
  monthlyProfit: number; // 만원 = 월매출 × 0.20
}
export interface Part7Numbers {
  projection: Part7Projection;
  lineup: Part7Lineup;
}

// 팔로워: 100일 ×3 / 1년 ×5 / 2년 ×10.  월매출: 100일 ×1.3 / 1년 ×1.8 / 2년 2,000만 고정.
// 라인업: 월매출 = 인원 × 2000만, 순익 = 월매출 × 0.20.
export function computePart7Numbers(input: {
  followers: number | null;
  revenue: number | null;
  lineupCount: number;
}): Part7Numbers {
  const f = input.followers != null && isFinite(input.followers) ? input.followers : null;
  const r = input.revenue != null && isFinite(input.revenue) ? input.revenue : null;
  const projection: Part7Projection = {
    followers: {
      now: f,
      d100: f != null ? Math.round(f * 3) : null,
      y1: f != null ? Math.round(f * 5) : null,
      y2: f != null ? Math.round(f * 10) : null,
    },
    revenue: {
      now: r,
      d100: r != null ? Math.round(r * 1.3) : null,
      y1: r != null ? Math.round(r * 1.8) : null,
      y2: r != null ? 2000 : null,
    },
  };
  const count = Math.max(0, Math.min(5, Math.floor(input.lineupCount || 0)));
  const monthlyRevenue = count * 2000;
  const monthlyProfit = Math.round(monthlyRevenue * 0.2);
  return { projection, lineup: { count, monthlyRevenue, monthlyProfit } };
}
