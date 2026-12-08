/* 가격 옵션 계산 (서버·브라우저 공용) — 얼리버드는 마감일(KST, 그날 포함)까지만 적용 */
import type { AcademyClass, PriceOption } from "./types";

export const todayKst = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

export function earlyActive(o: PriceOption, today = todayKst()): boolean {
  return o.earlyPrice != null && !!o.earlyUntil && today <= o.earlyUntil;
}

/** 지금 결제할 금액 */
export function optionPrice(o: PriceOption, today = todayKst()): number {
  return earlyActive(o, today) ? o.earlyPrice! : o.price;
}

/** 취소선으로 보여줄 원래 가격 (할인이 없으면 null) */
export function optionCompare(o: PriceOption, today = todayKst()): number | null {
  const now = optionPrice(o, today);
  const before = earlyActive(o, today) ? Math.max(o.listPrice ?? 0, o.price) : (o.listPrice ?? 0);
  return before > now ? before : null;
}

export const discountPct = (before: number, now: number) => Math.round((1 - now / before) * 100);

/** 개강일 없이 회차를 골라 신청하는 클래스의 일정 문구 — "4회차 · 10회차 중 선택" (옵션이 하나 이하면 null) */
export function optionLine(c: Pick<AcademyClass, "options">): string | null {
  return c.options && c.options.length > 1 ? `${c.options.map((o) => o.label.replace(/회$/, "회차")).join(" · ")} 중 선택` : null;
}

/* ── 기간 할인 (가격 옵션 없는 단일 가격 클래스) — 시작일~마감일(KST, 둘 다 그날 포함)에만 할인가.
 *    price 는 늘 정가로 두고 볼 때마다 계산하니, 마감 다음 날 아무도 손대지 않아도 정가로 돌아간다 */
type SaleClass = Pick<AcademyClass, "price" | "options" | "sale">;
export type SaleState = "pre" | "on" | "off";

/** 기간 할인 상태 — 할인 설정이 없거나 옵션 클래스면 null */
export function saleState(c: SaleClass, today = todayKst()): SaleState | null {
  if (!c.sale || c.options?.length) return null;
  if (c.sale.from && today < c.sale.from) return "pre";
  return today <= c.sale.until ? "on" : "off";
}

export const saleActive = (c: SaleClass, today = todayKst()) => saleState(c, today) === "on";

/** 지금 결제할 금액 (단일 가격 클래스) */
export function classPrice(c: SaleClass, today = todayKst()): number | null {
  return saleActive(c, today) ? c.sale!.price : c.price;
}

/** 취소선으로 보여줄 정가 (기간 할인 중이 아니면 null) */
export function classCompare(c: SaleClass, today = todayKst()): number | null {
  return saleActive(c, today) && c.price != null && c.price > c.sale!.price ? c.price : null;
}

/** "12월 특가" — 문구를 비워 두면 "기간 할인" */
export const saleName = (c: Pick<AcademyClass, "sale">) => c.sale?.label?.trim() || "기간 할인";

/** "2026-12-31" → "12/31" */
export const mmdd = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** 마감까지 남은 날 — "D-3" · 마감 당일은 "오늘 마감" */
export function saleDday(c: Pick<AcademyClass, "sale">, today = todayKst()): string {
  const left = Math.round((Date.parse(c.sale!.until) - Date.parse(today)) / 86400000);
  return left <= 0 ? "오늘 마감" : `D-${left}`;
}
