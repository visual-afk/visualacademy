/*
 * 관리자 클래스 폼 입력 → classes 테이블 컬럼. 브라우저(ClassForm)와 서버(API)가 같은 타입을 쓴다.
 * 폼에 없는 값(분야·대상·수료증 등)은 새 클래스면 분류에 맞춘 기본값, 편집이면 기존 값을 유지한다.
 */
import type { AcademyClass, ClassCategory, ClassSale, ClassType, PriceOption, RoadmapStep, SaleStatus, TaxType } from "./types";

export type ClassInput = {
  name: string;
  cat: ClassCategory;
  /** 폼의 운영 유형 (세미나는 분류로 결정) */
  opType: "offline" | "waitlist" | "online";
  step: RoadmapStep | null;
  date: string | null;
  /** 수업 날짜 여러 개 (12.08) — 첫 날짜가 date. 비우면 date 하나만 */
  sessions?: { date: string; capacity: number | null }[];
  dateMode?: "pick" | "all";
  day: string | null;
  time: string | null;
  capacity: number | null;
  place: string | null;
  months: number | null;
  price: number | null;
  /** 비어 있으면 단일 가격 */
  options: PriceOption[];
  /** 기간 할인 (단일 가격일 때만) — null 이면 할인 없음 */
  sale: ClassSale | null;
  saleStatus: SaleStatus;
  taxType: TaxType;
  summary: string;
  checklist: string[];
  prep: string;
  draft: boolean;
};

const CATS: ClassCategory[] = ["정석", "특강", "세미나", "경영", "온라인"];

/** 요약 소개 최대 글자 수 — 폼 입력칸과 서버 검증이 같이 쓴다 (12.08: 40 → 150) */
export const SUMMARY_MAX = 150;

/** 서버에서 입력 검증 — 통과하면 null */
export function validateClassInput(v: Partial<ClassInput>): string | null {
  if (!v.name?.trim()) return "클래스명을 입력해주세요";
  if (!v.cat || !CATS.includes(v.cat)) return "분류를 골라주세요";
  if (!v.opType || !["offline", "waitlist", "online"].includes(v.opType)) return "운영 유형을 골라주세요";
  if (v.draft) return null; // 임시저장은 이름·분류만 있으면 된다
  if (v.opType === "offline" && !v.date) return "개강일을 입력해주세요";
  if (v.date && !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) return "개강일 형식이 올바르지 않아요";
  if (v.capacity != null && (!Number.isInteger(v.capacity) || v.capacity < 1)) return "정원을 확인해주세요";
  if (v.dateMode && !["pick", "all"].includes(v.dateMode)) return "날짜 방식을 확인해주세요";
  if (v.sessions?.length) {
    if (v.sessions.length > 30) return "수업 날짜는 30개까지 넣을 수 있어요";
    const seen = new Set<string>();
    for (const s of v.sessions) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date ?? "")) return "수업 날짜 형식이 올바르지 않아요";
      if (seen.has(s.date)) return `같은 날짜(${s.date})가 두 번 들어가 있어요`;
      seen.add(s.date);
      if (s.capacity != null && (!Number.isInteger(s.capacity) || s.capacity < 1)) return `${s.date} 정원을 확인해주세요`;
    }
  }
  const opts = v.options ?? [];
  if (opts.length) {
    if (opts.length > 10) return "가격 옵션은 10개까지 넣을 수 있어요";
    for (const o of opts) {
      if (!o.label?.trim()) return "가격 옵션 이름을 입력해주세요 (예: 4회)";
      if (!Number.isInteger(o.price) || o.price < 0) return `'${o.label}' 옵션 가격을 확인해주세요`;
      if (o.listPrice != null && (!Number.isInteger(o.listPrice) || o.listPrice < 0)) return `'${o.label}' 정가를 확인해주세요`;
      if (o.earlyPrice != null) {
        if (!Number.isInteger(o.earlyPrice) || o.earlyPrice < 0) return `'${o.label}' 얼리버드 가격을 확인해주세요`;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(o.earlyUntil ?? "")) return `'${o.label}' 얼리버드 마감일을 입력해주세요`;
      }
    }
  } else if (v.cat !== "세미나" && !v.price) return "가격을 입력해주세요";
  if (v.sale && !opts.length) {
    const DATE = /^\d{4}-\d{2}-\d{2}$/;
    if (!Number.isInteger(v.sale.price) || v.sale.price < 0) return "할인가를 확인해주세요";
    if (!v.price || v.sale.price >= v.price) return "할인가는 정가보다 작아야 해요";
    if (!DATE.test(v.sale.until ?? "")) return "기간 할인 마감일을 입력해주세요";
    if (v.sale.from && !DATE.test(v.sale.from)) return "기간 할인 시작일 형식이 올바르지 않아요";
    if (v.sale.from && v.sale.from > v.sale.until) return "기간 할인 마감일이 시작일보다 빨라요";
    if ((v.sale.label ?? "").length > 20) return "기간 할인 문구는 20자 이내로 입력해주세요";
  }
  if (v.saleStatus && !["on", "soldout", "hidden"].includes(v.saleStatus)) return "판매 상태를 확인해주세요";
  if ((v.summary ?? "").length > SUMMARY_MAX) return `요약 소개는 ${SUMMARY_MAX}자 이내로 입력해주세요`;
  return null;
}

function dbType(v: ClassInput, prev?: AcademyClass): ClassType {
  if (v.opType === "online") return "online";
  if (v.opType === "waitlist") return prev?.type === "upcoming" ? "upcoming" : "waitlist";
  return v.cat === "세미나" ? "seminar" : "offline";
}

export function classColumns(v: ClassInput, prev?: AcademyClass) {
  const type = dbType(v, prev);
  return {
    name: v.name.trim(),
    cat: v.cat,
    type,
    field: prev?.field ?? (v.cat === "경영" || v.cat === "온라인" ? "경영·마케팅" : "모발과학"),
    target: prev?.target ?? (v.cat === "정석" && v.step === 1 ? "입문" : "전체"),
    step: v.step,
    level: v.cat === "정석" ? (v.step ?? prev?.level ?? null) : null,
    date: type === "online" || type === "waitlist" || type === "upcoming" ? null : (v.sessions?.[0]?.date ?? v.date),
    // 날짜 여러 개 — 폼이 sessions 를 보낸 저장에서만 칸을 건드린다 (예전 폼 탭에서 다른 저장이 날짜를 지우지 않게)
    ...("sessions" in v
      ? {
          sessions:
            type === "online" || type === "waitlist" || type === "upcoming"
              ? []
              : (v.sessions ?? []).map((s) => ({
                  date: s.date,
                  // 날짜별 정원은 날짜를 골라 수강하는 강의에서 날짜가 2개 이상일 때만 의미가 있다
                  capacity: (v.dateMode ?? "pick") === "pick" && (v.sessions?.length ?? 0) > 1 ? (s.capacity ?? null) : null,
                })),
          date_mode: v.dateMode ?? "pick",
        }
      : {}),
    day: type === "online" ? "상시" : v.day,
    time: type === "online" ? null : v.time,
    capacity: type === "online" ? null : v.capacity,
    place: type === "online" ? "온라인" : v.place,
    months: type === "online" ? v.months : null,
    // 옵션이 있으면 대표 가격 = 가장 싼 옵션 (목록·정렬·'~원부터' 표시용)
    price: v.options?.length ? Math.min(...v.options.map((o) => o.price)) : v.price,
    price_options: (v.options ?? []).map((o) => ({
      label: o.label.trim(),
      price: o.price,
      ...(o.listPrice ? { listPrice: o.listPrice } : {}),
      ...(o.earlyPrice != null && o.earlyUntil ? { earlyPrice: o.earlyPrice, earlyUntil: o.earlyUntil } : {}),
    })),
    // 기간 할인은 옵션 없는 클래스만 — 옵션으로 바꾸거나 할인을 끄면 비운다.
    // 할인을 넣거나 빼는 저장에서만 칸을 건드린다 (0011 마이그레이션 전이나 예전 폼 탭에서도 다른 저장이 막히지 않게)
    ...("sale" in v && (v.sale || prev?.sale) ? saleColumns(v.options?.length ? null : v.sale) : {}),
    sale_status: v.saleStatus ?? "on",
    tax_type: v.taxType,
    summary: v.summary.trim(),
    cert: prev?.cert ?? false,
    noob: prev?.noob ?? (v.step === 1),
    draft: v.draft,
    updated_at: new Date().toISOString(),
  };
}

function saleColumns(sale: ClassSale | null | undefined) {
  return {
    sale_price: sale ? sale.price : null,
    sale_from: sale?.from || null,
    sale_until: sale ? sale.until : null,
    sale_label: sale?.label?.trim() || null,
  };
}

/** 새 클래스 slug — 한글 이름은 URL 에 쓰기 어려워 분류+시각으로 만든다 (나중에 바꿔도 id 는 그대로) */
export function newSlug(cat: ClassCategory): string {
  const prefix: Record<ClassCategory, string> = { 정석: "designer", 특강: "special", 세미나: "seminar", 경영: "biz", 온라인: "online" };
  return `${prefix[cat]}-${Date.now().toString(36)}`;
}

/** 폼에서 비워 둔 항목은 저장하지 않는다 → 고객 화면에는 기본 문구가 나온다 */
export function detailPatch(v: Pick<ClassInput, "checklist" | "prep">, prev: Record<string, unknown> = {}) {
  const next: Record<string, unknown> = { ...prev };
  const list = v.checklist.map((s) => s.trim()).filter(Boolean);
  if (list.length) next.checklist = list;
  else delete next.checklist;
  if (v.prep.trim()) next.prep = v.prep.trim();
  else delete next.prep;
  return next;
}
