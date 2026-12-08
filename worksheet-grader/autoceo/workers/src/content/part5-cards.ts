// PART 5 — 시그니처 진단 (오각형). 훈련장 7문항 정답표 + 오각형 5항목 정의 + 수익 시뮬 계산.
// 정답/해설은 화면(위젯)에서 즉시 보여줘요. 서버는 라벨·정답키·계산만 참조해요.
// 근거: docs/PART5_AI_Grading_Guide.md §4~6(정답표) · §13(시뮬) · §10-1(최저 2항목 우선순위) · §7(등급)

// ── 오각형 5항목 ──
export type Part5AxisKey = 'instagram' | 'store' | 'designer' | 'signature' | 'customerfit';
export interface Part5Axis {
  key: Part5AxisKey;
  label: string; // 화면·리포트 표기 (강의 용어 그대로)
  question: string; // 위젯 질문
  example: string; // 입력 예시
}
export const PART5_AXES: Part5Axis[] = [
  { key: 'instagram', label: '인스타', question: '지금 어떤 무드예요?', example: '화이트톤 차분한 무드' },
  { key: 'store', label: '매장', question: '이 사람이 있는 공간은 어떤 분위기예요?', example: '우드톤 조용한 살롱' },
  { key: 'designer', label: '디자이너', question: '실제 성격이랑 말투는 어때요?', example: '텐션 높고 말 빠름' },
  { key: 'signature', label: '시그니처', question: '주력 시술이랑 결은 뭐예요?', example: '레이어드컷, 키치한 결' },
  { key: 'customerfit', label: '고객핏', question: '실제로 어떤 손님이 와요?', example: '20대 초반 대학생' },
];
export const PART5_AXIS_LABELS: Part5AxisKey[] = ['instagram', 'store', 'designer', 'signature', 'customerfit'];

// ── 훈련장 7문항 정답키 (화면 즉시 채점용 · 서버는 라벨/정답만 참조) ──
// 근거: §4-1 강남점 4인, §5-1 자기잠식, §6-1 활동명 심사
export interface Part5TrainingKey {
  id: string;
  label: string; // 리포트/서버에서 문항을 부를 이름
  answer: string; // 사람이 읽는 정답
}
export const PART5_TRAINING_KEYS: Part5TrainingKey[] = [
  { id: 'sol', label: '강남점 · 솔 진단', answer: '어긋남 (옷차림)' },
  { id: 'byeol', label: '강남점 · 별 진단', answer: '괜찮음' },
  { id: 'kai', label: '강남점 · 카이 진단', answer: '괜찮음' },
  { id: 'bom', label: '강남점 · 봄 진단', answer: '어긋남 (시술)' },
  { id: 'cannibal_1', label: '자기잠식 · 몰아줄까요', answer: '그대로 둔다' },
  { id: 'cannibal_2', label: '자기잠식 · 매출로 뒤집기', answer: 'A 그대로 / B 조정' },
  { id: 'naming', label: '활동명 · 루나 심사', answer: '다시 지어요' },
];
export const PART5_TRAINING_TOTAL = 7;
const LABEL_BY_ID: Record<string, string> = Object.fromEntries(PART5_TRAINING_KEYS.map((t) => [t.id, t.label]));
export function trainingLabel(id: string): string {
  return LABEL_BY_ID[id] || id;
}

// ── 등급 (§7 총점 구간) ──
export function gradeForTotal(total: number): string {
  if (total >= 21) return '잘 맞아떨어져요';
  if (total >= 14) return '손볼 수 있어요';
  if (total >= 8) return '정리가 필요해요';
  return '시그니처부터 다시 잡아요';
}

// ── 최저 2항목 (§10-1 동점 우선순위: 디자이너 > 인스타 > 시그니처 > 고객핏 > 매장) ──
const TIE_PRIORITY: Part5AxisKey[] = ['designer', 'instagram', 'signature', 'customerfit', 'store'];
export function lowestTwoAxisKeys(scores: Record<Part5AxisKey, number>): Part5AxisKey[] {
  return [...PART5_AXIS_LABELS]
    .sort((a, b) => {
      const d = scores[a] - scores[b];
      if (d !== 0) return d; // 낮은 점수 먼저
      return TIE_PRIORITY.indexOf(a) - TIE_PRIORITY.indexOf(b);
    })
    .slice(0, 2);
}

// ── 수익 시뮬레이터 (§13-2 · PRD STEP6) ──
export interface Part5SimInput {
  designerCount: number | null;
  currentRevenue: number | null; // 만원
  alignedRevenue: number | null; // 만원
}
export interface Part5Numbers {
  hasInput: boolean; // 정렬후 매출이 있어야 계산 성립
  deltaMonth: number; // 증분 월 (만원)
  deltaYear: number; // 증분 연 (만원)
  profitMonth: number; // 순이익 월 (정렬후 × 15%)
  shortfall: number; // 2,000까지 부족액 (만원)
  canSecondStore: boolean; // 순이익 월 ≥ 2,000
  overreach: boolean; // 정렬후가 현재의 2배 초과 (§13-3 비현실적)
}
export function computePart5Numbers(s: Part5SimInput): Part5Numbers {
  const cur = s.currentRevenue ?? 0;
  const aligned = s.alignedRevenue ?? 0;
  const hasInput = aligned > 0;
  const deltaMonth = aligned - cur;
  const deltaYear = deltaMonth * 12;
  const profitMonth = Math.round(aligned * 0.15);
  const shortfall = Math.max(0, 2000 - profitMonth);
  const canSecondStore = profitMonth >= 2000;
  const overreach = cur > 0 && aligned > cur * 2;
  return { hasInput, deltaMonth, deltaYear, profitMonth, shortfall, canSecondStore, overreach };
}
