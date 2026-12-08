import { classPrice, optionPrice } from "./pricing";
import type { AcademyClass, TaxType } from "./types";

const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

/** 오늘 날짜(자정 기준). 백엔드 연동 후에는 서버 시간을 쓰도록 바꿀 수 있다 */
export function today(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dday(dateStr: string): number {
  return Math.round((parseDate(dateStr).getTime() - today().getTime()) / 86400000);
}

/** D-5 / D-day / D+3 */
export function ddayLabel(dateStr: string): string {
  const dd = dday(dateStr);
  if (dd === 0) return "D-day";
  return dd > 0 ? `D-${dd}` : `D+${Math.abs(dd)}`;
}

export function weekday(dateStr: string): string {
  return DAY_NAMES[parseDate(dateStr).getDay()];
}

/** 2026-10-21 → 10.21(수) */
export function shortDate(dateStr: string): string {
  const d = parseDate(dateStr);
  return `${d.getMonth() + 1}.${d.getDate()}(${DAY_NAMES[d.getDay()]})`;
}

/**
 * 수업 날짜 여러 개 표시 (12.08)
 * - all(모든 날짜에 수업 · 여러 회차): "총 2회 · 12.9(수) · 12.23(수)"
 * - pick(날짜 중 하나를 골라 수강): "12.9(수) · 12.23(수)"
 * 날짜가 하나면 두 방식 모두 "12.9(수)". 빈 값은 빼고, 입력한 순서 그대로 보여준다.
 * 아직 DB 에 날짜 여러 개를 담을 자리가 없어 고객 화면에는 연결 전 — 저장이 생기면 목록·상세·구매창에서 쓴다.
 */
export function sessionDatesLabel(dates: string[], mode: "pick" | "all"): string {
  const list = dates.filter(Boolean);
  const text = list.map(shortDate).join(" · ");
  return mode === "all" && list.length > 1 ? `총 ${list.length}회 · ${text}` : text;
}

/** 2026-10-21 → 2026.10.21 (수) */
export function fullDate(dateStr: string): string {
  return `${dateStr.replace(/-/g, ".")} (${weekday(dateStr)})`;
}

export function won(n: number): string {
  return n.toLocaleString("ko-KR") + "원";
}

/** 디자이너의 정석 레벨 1~4 — 금액이 0으로 들어가 있으면 '0원'·'무료' 대신 '가격 문의'로 보여준다 (12.07) */
export const PRICE_ASK = "가격 문의";
export function isLevelClass(c: Partial<Pick<AcademyClass, "cat" | "level">>): boolean {
  return c.cat === "정석" && c.level != null && c.level >= 1 && c.level <= 4;
}

/** 가격 옵션 한 줄 금액 — 레벨 1~4의 0원은 '가격 문의' */
export function optionWon(c: Partial<Pick<AcademyClass, "cat" | "level">>, n: number): string {
  return n === 0 && isLevelClass(c) ? PRICE_ASK : won(n);
}

export function priceLabel(c: Pick<AcademyClass, "price" | "options"> & Partial<Pick<AcademyClass, "cat" | "level" | "sale">>): string {
  if (c.options && c.options.length > 1) {
    const min = Math.min(...c.options.map((o) => optionPrice(o)));
    return min === 0 && isLevelClass(c) ? PRICE_ASK : `${won(min)}~`;
  }
  if (c.options?.length === 1) return optionWon(c, optionPrice(c.options[0]));
  // 기간 할인 중이면 할인가
  const price = classPrice({ price: c.price, options: c.options, sale: c.sale });
  if (price === null) return "미정";
  if (price === 0) return isLevelClass(c) ? PRICE_ASK : "무료";
  return won(price);
}

export function dayLabel(day: string | null): string {
  if (!day) return "요일 미정";
  if (day === "상시") return "상시";
  if (day === "미정") return "요일 미정";
  return `${day}요일`;
}

/** 과세 상품의 입력 가격은 부가세 포함 최종가 — 공급가액 = 가격/1.1 반올림 */
export function taxBreakdown(price: number, taxType: TaxType) {
  if (taxType === "exempt") return { supply: price, vat: 0 };
  const supply = Math.round(price / 1.1);
  return { supply, vat: price - supply };
}

export function taxNote(price: number, taxType: TaxType): string {
  if (taxType === "exempt") return "부가세 없음 (면세)";
  const { supply, vat } = taxBreakdown(price, taxType);
  return `공급가액 ${won(supply)} + 부가세 ${won(vat)}`;
}

/** 01012345678 → 010-1234-5678 */
export function formatPhone(digits: string): string {
  const d = digits.replace(/\D/g, "");
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return digits;
}
