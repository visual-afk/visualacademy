import "server-only";
import { getInquiries } from "./api";
import { getSettleRows } from "./adminMisc";
import { getOpsOrders } from "./adminOps";
import { dayDiff, kstToday } from "./opsStatus";

/*
 * 관리자 홈 '오늘 할 일' (12.07 통합 관리자 시안 p-home) — 지금 DB로 셀 수 있는 것만 센다.
 * 셀 수 없는 칸(신청완료·입금시트·구매평)은 null → 화면에서 '–' 와 이유를 보여준다.
 */
export type TodaySummary = {
  today: string;
  /** 오늘 수업이 있는 오프라인 수강확정 건 (강의 당일 수강완료 처리 대상) */
  todayDone: number;
  /** 시청 기간이 오늘부터 14일 안에 끝나는 온라인 수강 */
  soon: number;
  /** 답변 안 한(완료 아닌) 제휴·가맹 문의 */
  ask: number;
  /** 확인 대기 중인 취소·환불 요청 */
  claims: number;
  month: { done: number; nDone: number; wait: number; nWait: number; refund: number; nRefund: number };
};

export async function getTodaySummary(): Promise<TodaySummary> {
  const today = kstToday();
  const ym = today.slice(0, 7);
  const [orders, inquiries, settle] = await Promise.all([getOpsOrders(), getInquiries(), getSettleRows()]);

  const todayDone = orders.filter((o) => !o.online && o.status === "수강확정" && o.classDate === today).length;

  /* 재결제하면 같은 회원·강의 주문이 여러 개라 (강의, 연락처) 로 한 번만 센다 */
  const soonKeys = new Set(
    orders
      .filter((o) => o.online && o.hasEnrollment && o.expiresAt && o.status !== "신청취소")
      .filter((o) => {
        const d = dayDiff(o.expiresAt as string, today);
        return d >= 0 && d <= 14;
      })
      .map((o) => `${o.classId}|${o.phone || o.name}`),
  );

  const ask = inquiries.filter((q) => q.status !== "done").length;
  const claims = orders.filter((o) => o.status === "취소신청").length;

  /* 이번 달 매출 — 정산 화면과 같은 기준 (결제일 기준, 부분환불 차감) */
  const thisMonth = settle.filter((r) => r.paidAt.startsWith(ym));
  const sum = (rows: typeof thisMonth) => rows.reduce((s, r) => s + r.amount - r.refunded, 0);
  const done = thisMonth.filter((r) => r.status === "수강완료");
  const wait = thisMonth.filter((r) => r.status === "수강확정");
  const refunded = orders.filter((o) => o.refunded > 0 && o.refundedAt?.startsWith(ym));

  return {
    today,
    todayDone,
    soon: soonKeys.size,
    ask,
    claims,
    month: {
      done: sum(done),
      nDone: done.length,
      wait: sum(wait),
      nWait: wait.length,
      refund: refunded.reduce((s, o) => s + o.refunded, 0),
      nRefund: refunded.length,
    },
  };
}
