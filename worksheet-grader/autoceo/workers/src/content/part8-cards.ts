// PART 8 — 대표 결재함 6 안건 + STEP 1 계산 helper.
// 기대 결재(expected)는 내부 판정용. 화면·이메일에 "정답"으로 노출하지 않는다(첨삭기준서 §0·§1.3).
// 첨삭 본문/톤은 rubric(첨삭기준서)이 결정하고, 여기 값은 렌더러 라벨과 AI user content 구성에 쓰인다.

export type Part8Decision = '승인' | '반려' | '조건부';

export interface Part8Anmun {
  id: string; // '08-01'..'08-06'
  drafter: string; // 기안자
  situation: string; // 이메일 태그 / 화면 제목용 짧은 상황
  brief: string; // 기안 내용 전문(위젯 표시용)
  options: Part8Decision[]; // 결재 선택지 (승인/반려/조건부)
  expected: Part8Decision; // 기대 결재 (내부 판정용)
}

// 기대 결재 = 반려/반려/조건부/반려/승인/반려 (첨삭기준서 §4)
export const PART8_ANMUN: Part8Anmun[] = [
  {
    id: '08-01',
    drafter: '2호점 점장',
    situation: '아침 조회 운영 방식 변경',
    brief:
      '아침 조회에서 전달할 공지가 많아요.\n진행자 발언 시간을 70%로 늘리고,\n조회 시간도 20분으로 늘리고 싶어요.',
    options: ['승인', '반려', '조건부'],
    expected: '반려',
  },
  {
    id: '08-02',
    drafter: '관리팀',
    situation: '전 지점 CCTV 설치 및 매일 확인 공지',
    brief:
      '전 지점에 CCTV를 설치하고,\n단톡방에 "매일 확인한다"고 공지하려고 해요.',
    options: ['승인', '반려', '조건부'],
    expected: '반려',
  },
  {
    id: '08-03',
    drafter: '신사점 원장',
    situation: '신사점 방문 빈도 조정',
    brief:
      '디자이너 갈등으로 재방률이 떨어지고 있어요.\n대표님 방문 빈도를 어떻게 할지 정해주세요.\n다른 네 개 지점은 안정적이에요.',
    options: ['승인', '반려', '조건부'],
    expected: '조건부',
  },
  {
    id: '08-04',
    drafter: '인사팀',
    situation: '셀카 3주 미제출자 벌금 부과',
    brief:
      '아침 셀카를 3주째 안 올리는 디자이너가 있어요.\n벌금 제도를 도입하려고 해요.',
    options: ['승인', '반려', '조건부'],
    expected: '반려',
  },
  {
    id: '08-05',
    drafter: '본인',
    situation: '가격 인상 및 이탈 손님 처리',
    brief:
      '{main}(시술명) 가격을 {price}에서 올리려고 해요.\n이탈하는 손님은 어떻게 할까요?',
    options: ['승인', '반려', '조건부'],
    expected: '승인',
  },
  {
    id: '08-06',
    drafter: '채용팀',
    situation: '지점 2개 시점 슈퍼바이저 채용',
    brief:
      '지점이 두 개인데 관리가 어려워요.\n슈퍼바이저를 채용하려고 해요.',
    options: ['승인', '반려', '조건부'],
    expected: '반려',
  },
];

export function getAnmun(id: string): Part8Anmun | undefined {
  return PART8_ANMUN.find((a) => a.id === id);
}

// ── STEP 1 계산 (PRD STEP1 실시간 계산식) ──
export interface Part8Step1Input {
  currentDesigners: number;
  currentMonthlyRevenue: number; // 만원
  ownRevenue: number; // 만원 (본인 직접 친 매출)
  mainService: string; // 메인 시술명 (이메일 표기용, 계산 미사용)
  currentPrice: number; // 원 (메인 시술 현재가)
  annualIncreaseRate: number; // % (연 인상률 5~20)
  targetBranches: number;
  designersPerBranch: number;
}

export interface Part8Numbers {
  dependency: number | null; // 매출 의존도 % (본인÷총매출×100)
  projected: { y3: number; y5: number; y10: number; y18: number }; // 원, 인상 후 예상가
  multiple18: number | null; // 18년 후 현재가 대비 배수
  groupMonthly: number; // 5년 후 그룹 월매출 (만원) — 디자이너 1인 2,000만 고정
  groupAnnual: number; // 5년 후 그룹 연매출 (만원)
}

const DESIGNER_MONTHLY = 2000; // 디자이너 1인 목표 월매출 2,000만원 고정 (PRD STEP1)

export function computePart8Numbers(s: Part8Step1Input): Part8Numbers {
  const total = s.currentMonthlyRevenue;
  const dependency =
    total > 0 && s.ownRevenue >= 0 ? Math.round((s.ownRevenue / total) * 100) : null;

  const grow = (yr: number) =>
    s.currentPrice > 0 ? Math.round(s.currentPrice * Math.pow(1 + s.annualIncreaseRate / 100, yr)) : 0;
  const projected = { y3: grow(3), y5: grow(5), y10: grow(10), y18: grow(18) };
  const multiple18 =
    s.currentPrice > 0 ? Math.round((projected.y18 / s.currentPrice) * 10) / 10 : null;

  const groupMonthly = s.targetBranches * s.designersPerBranch * DESIGNER_MONTHLY;
  const groupAnnual = groupMonthly * 12;

  return { dependency, projected, multiple18, groupMonthly, groupAnnual };
}

// ── STEP 3 적격 심사 판정 (첨삭기준서 §5.1) ──
export type Part8Eligibility = '적격' | '조건부 적격' | '재검토';

export function computePart8Eligibility(groupACount: number, groupBCount: number): Part8Eligibility {
  if (groupACount >= 4 && groupBCount <= 1) return '적격';
  if (groupACount <= 2 && groupBCount >= 3) return '재검토';
  return '조건부 적격'; // A 3 & B 2, 그 외 조합 (부적격 라벨은 쓰지 않음)
}
