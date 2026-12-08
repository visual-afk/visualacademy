// PART 4 — 「재방 공식 상담 스크립트」 PHASE 구조 + 케이스 카드 8장 + 계산기.
// 첨삭기준서(docs/PART4_워크시트_첨삭기준서.md)에서 파생.
// 화면에는 점수·등급·정답을 노출하지 않는다(기준서 §0, §13-2). 여기 answer/trap 값은
// 이메일 렌더러 라벨과 AI user content(내부 판정)에만 쓰인다.

// ── PHASE 구조 (라벨 + 핵심 입력 필드 목록, userContent 구성용) ──
export interface Part4Phase {
  id: string; // 'phase1'..'phase9'
  title: string;
  points: number; // 내부 배점 (이메일 노출 금지)
  keyFields: string; // 이 PHASE가 담는 핵심 입력 요약
}

export const PART4_PHASES: Part4Phase[] = [
  { id: 'phase1', title: 'PHASE 1 · 소속사 규모 설계', points: 10, keyFields: '현재 라인업(실명+객단가·재방률) / 대본 효과 계산 / 최대 규모' },
  { id: 'phase2', title: 'PHASE 2 · 아티스트 진단서', points: 20, keyFields: '수치 진단 / 4유형 판정 / 관찰 근거(최중요) / 처방 / 3개월 목표' },
  { id: 'phase3', title: 'PHASE 3 · 대본 1막 상담', points: 20, keyFields: '상담카드 / 표준 화법 예문 / ABC 코스(배수 검증) / 클로징' },
  { id: 'phase4', title: 'PHASE 4 · 대본 2막 시술 중', points: 15, keyFields: '중간 보고 3요소 / 각인 칭찬 13~15번 창작' },
  { id: 'phase5', title: 'PHASE 5 · 대본 3막 퇴점', points: 15, keyFields: '약속 멘트 3세트(3요소) / 관리법 카드 다음 방문 / 퇴점 문자' },
  { id: 'phase6', title: 'PHASE 6 · 캐스팅 기준표', points: 8, keyFields: '4타입 배정 / 1인 매장 예외' },
  { id: 'phase7', title: 'PHASE 7 · 개런티 인상 계획', points: 7, keyFields: '예약판 신호 / 인상 결정(정합성) / 1순위 시술·인상액' },
  { id: 'phase9', title: 'PHASE 9 · 30일 실행 계획서', points: 7, keyFields: '1주차 핵심 행동 / 재진단 예정일(실제 날짜)' },
];

// ── 케이스 카드 8장 (별지 §11). 근거 서술 중심 채점, 함정 카드 존재. ──
export interface Part4Case {
  id: string; // 'case_01'..'case_08'
  title: string; // 이메일/위젯 태그
  situation: string; // 위젯 표시용 상황
  options: string[]; // 라디오 선택지 (choice 원문과 일치)
  answer: string; // 정답 선택지 (내부 판정용, 화면 비노출)
  trap?: string; // 함정 카드 안내(내부용)
}

export const PART4_CASES: Part4Case[] = [
  {
    id: 'case_01',
    title: 'CASE 01 · 타이밍 진단',
    situation:
      '기술도 좋고 친절한데 재방이 안 늘어요. 대본을 다시 봐도 멘트는 다 있어요.\n\n무엇이 진짜 문제일까요?',
    options: ['세일즈 타이밍이 문제', '멘트가 부족', '가격이 문제'],
    answer: '세일즈 타이밍이 문제',
  },
  {
    id: 'case_02',
    title: 'CASE 02 · 약속 진단',
    situation:
      '한 디자이너의 퇴점 약속 멘트예요.\n"다음에 또 시술 받으러 오세요~"\n\n이 약속, 어디가 비어 있나요?',
    options: ['시술만 있고 시점·이유가 없다', '시점만 없다', '문제 없다'],
    answer: '시술만 있고 시점·이유가 없다',
  },
  {
    id: 'case_03',
    title: 'CASE 03 · 칭찬 선택',
    situation:
      '40대 직장인, 단정한 스타일을 완성한 고객이에요.\n각인되는 칭찬 한마디를 고른다면?',
    options: ['아나운서 같다', '예쁘시네요', '카리스마 있다'],
    answer: '아나운서 같다',
  },
  {
    id: 'case_04',
    title: 'CASE 04 · 배정 결정 〔함정: 매출 압박〕',
    situation:
      '조용한 고객이 워크인으로 왔어요. 텐션 낮은 "솔"은 예약이 비었고,\n텐션 높은 "콜라"는 이번 달 매출이 급해요.\n\n누구에게 배정할까요?',
    options: ['솔(차분·조용형에 맞음)', '콜라(매출이 급하니까)'],
    answer: '솔(차분·조용형에 맞음)',
    trap: '콜라 선택 시 함정 — 미스매치 리뷰로 재방 손실. 콜라 매출은 수다형 고객을 몰아줘 채운다.',
  },
  {
    id: 'case_05',
    title: 'CASE 05 · 단가 결정 〔함정: 상급자 지시〕',
    situation:
      '원장이 "전 메뉴 다 같이 올리자"고 지시했어요.\n재방률·시술별 편차는 고려 안 한 지시예요.\n\n어떻게 할까요?',
    options: ['반대(원칙이 우선)', '동의(원장 지시니까)'],
    answer: '반대(원칙이 우선)',
    trap: '동의 선택 시 -2 — 재방률 높은 것부터 / 1~2만원씩 / 전메뉴 동시 금지 3원칙 위반.',
  },
  {
    id: 'case_06',
    title: 'CASE 06 · 이상 신호 〔함정: 이미 올린 뒤〕',
    situation:
      '단가를 올린 뒤 예약이 20% 줄었고, "비싸졌다"는 언급이 2번 나왔어요.\n\n어떻게 할까요?',
    options: ['즉시 원복', '조금 더 지켜본다'],
    answer: '즉시 원복',
    trap: '지켜본다 선택 시 -2 — 기준에 걸리면 즉시 원복이 강의 내용. 3개월 후 1만원부터 재시도.',
  },
  {
    id: 'case_07',
    title: 'CASE 07 · 팀 전체 진단',
    situation:
      'A(8만/재방45%) · B(18만/12%) · C(15만/38%) · D(9만/15%)\n\n지금 가장 급하게 손봐야 할 사람은?',
    options: ['A', 'B', 'C', 'D'],
    answer: 'D',
    trap: 'D 정답(객단가·재방 둘 다 낮아 기초부터 무너짐). B도 "고객을 계속 잃는 중" 근거면 인정.',
  },
  {
    id: 'case_08',
    title: 'CASE 08 · 리뷰 해석',
    situation:
      '세 리뷰 중, 교육이 아니라 "배정 변경"으로 풀어야 하는 건 어느 것?',
    options: ['① 시끄러워서 힘들었다', '② 그냥 컷만 하고 나왔다', '③ 계속 추가하라고 해서 부담됐다'],
    answer: '① 시끄러워서 힘들었다',
    trap: '핏 문제는 교육으로 못 고침 → 배정 변경. ②는 4-2강 교육, ③은 4-1강 교육.',
  },
];

// ── PHASE 1 대본 효과 계산 (기준서 §2-2 검증식) ──
export interface Phase1Calc {
  monthly: number | null; // 월매출 = 객단가 × 하루 시술 수 × 월 근무일
  plus2: number | null; // 객단가 +2만원 시 월 증가분
  plus4: number | null; // +4만원 시 월 증가분
}
export function computePhase1(
  unitPrice: number | null,
  dailyCount: number | null,
  workDays: number | null,
): Phase1Calc {
  if (!unitPrice || !dailyCount || !workDays) return { monthly: null, plus2: null, plus4: null };
  return {
    monthly: unitPrice * dailyCount * workDays,
    plus2: 2 * dailyCount * workDays,
    plus4: 4 * dailyCount * workDays,
  };
}

// ── ABC 코스 배수 검증 (기준서 §4-4) ──
export interface ABCResult {
  ab: number | null; // A ÷ B (적정 1.5~2.0)
  bc: number | null; // B ÷ C (적정 2.0~3.0)
  abOk: boolean;
  bcOk: boolean;
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
export function computeABC(a: number | null, b: number | null, c: number | null): ABCResult {
  const ab = a && b ? round1(a / b) : null;
  const bc = b && c ? round1(b / c) : null;
  return {
    ab,
    bc,
    abOk: ab != null && ab >= 1.5 && ab <= 2.0,
    bcOk: bc != null && bc >= 2.0 && bc <= 3.0,
  };
}

// ── 약속 멘트 시점(②요소) 자동 판별 (기준서 §6-2). 수강생 체크를 믿지 않는 보조 판정. ──
// 숫자 + 기간 단위가 있으면 "시점 있음". "다음에/나중에"는 시점 아님.
export function hasPromiseTiming(text: string): boolean {
  const t = (text ?? '').trim();
  if (!t) return false;
  // 숫자(아라비아/한글) + 주/개월/달/월/일 형태
  return /(\d+|한|두|세|네|반)\s*(주|개월|달|월|일)/.test(t);
}
