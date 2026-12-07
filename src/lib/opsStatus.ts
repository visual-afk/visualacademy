/**
 * 수강 운영 화면(신청자 목록 · 수강 관리)의 상태 묶음 — 시안의 3단계를 실제 orders.status 에 맞춘 것.
 *   수강대기 = 입금대기 · 수강확정 · 취소신청 (아직 수업 전, 정산 보류)
 *   수강완료 = 수강완료
 *   환불     = 신청취소 (환불했거나 입금 전에 취소된 건)
 * 서버·브라우저 어디서나 쓰는 순수 함수.
 */
export type Bucket = "wait" | "done" | "refund";
export const BUCKET_LABEL: Record<Bucket, string> = { wait: "수강대기", done: "수강완료", refund: "환불" };

export function bucketOf(status: string): Bucket {
  if (status === "수강완료") return "done";
  if (status === "신청취소") return "refund";
  return "wait";
}

/** 상태 배지 — 시안 색(수강대기 노랑 · 수강완료 민트 · 환불 빨강)을 따르고, 실제 상태가 더 자세하면 그 이름을 쓴다 */
export function statusChip(o: { status: string; payStatus: string | null }): { label: string; tone: "amber" | "mint" | "red" | "" } {
  switch (o.status) {
    case "입금대기":
      return { label: "입금 대기", tone: "amber" };
    case "수강확정":
      return { label: "수강대기", tone: "amber" };
    case "취소신청":
      return { label: "취소 요청", tone: "red" };
    case "수강완료":
      return { label: "수강완료", tone: "mint" };
    case "신청취소":
      return o.payStatus === "환불완료" || o.payStatus === "부분환불" ? { label: o.payStatus === "부분환불" ? "부분 환불" : "환불", tone: "red" } : { label: "신청 취소", tone: "" };
    default:
      return { label: o.status, tone: "" };
  }
}

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
/** 2026-12-07 → 2026.12.07 */
export const dot = (d: string) => d.replace(/-/g, ".");
/** 'YYYY-MM-DD' 두 날짜 사이 일수 (a - b) — 시간대와 상관없이 날짜만 비교 */
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
/** 오늘 날짜 (한국 시간) YYYY-MM-DD — 서버에서 구해 화면에 넘겨 서버·브라우저 계산을 맞춘다 */
export const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
