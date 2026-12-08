/**
 * 오프라인 강의 환불 비율 — 강의일까지 남은 날 수 기준.
 * 고객 화면 규정(src/lib/classes.ts REFUND_POLICY.offline)과 같은 내용:
 *   7일 전까지 100% · 6~4일 전 90% · 3~1일 전 50% · 당일(0일)부터 환불 불가.
 * 온라인 강의는 비율이 아니라 '시청 전 전액 · 시청 후 불가'라서 이 함수를 쓰지 않는다.
 * 순수 함수 — 서버·브라우저 어디서나 불러 쓸 수 있다.
 */
export function refundRate(daysBefore: number): 0 | 50 | 90 | 100 {
  if (daysBefore >= 7) return 100;
  if (daysBefore >= 4) return 90;
  if (daysBefore >= 1) return 50;
  return 0;
}
