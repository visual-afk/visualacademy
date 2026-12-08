/* 마이페이지 목업 — 로그인 연동 후 GET /api/me, /api/me/applications 등으로 대체 */
import { dday } from "@/lib/format";
import type { TaxType } from "@/lib/types";

export const me = {
  initial: "김",
  name: "김민지",
  grade: "정회원",
  email: "minji@example.com",
  phone: "010-1234-5678",
};

export type ApplicationStatus = "수강 확정" | "입금 대기" | "수강 완료" | "취소 요청" | "신청 취소";

export type MyApplication = {
  /** 실제 주문 id — 취소 신청에 쓴다 (목업은 없음) */
  orderId?: string;
  cat: string;
  title: string;
  slug?: string;
  when: string;
  place: string;
  status: ApplicationStatus;
  price: number;
  thumb: string;
  /** 온라인 강의 주문이면 true — 수강확정 후에는 온라인 수강 탭에서 보여준다 */
  online?: boolean;
  /** 오프라인 개강일 (YYYY-MM-DD) — D-day·취소 가능 여부 계산 */
  date?: string;
  /** 클래스 id — 온라인 수강권(시청 여부)과 연결 */
  classId?: number;
  /** 결제 금액 일부·전부가 환불됐으면 true (신청 취소 → 환불 완료로 표시) */
  refunded?: boolean;
  /** 취소·환불 신청 정보 (취소 요청 상태) */
  cancelRequest?: { reason: string; requestedAt: string };
  /** 관리자가 취소·환불 신청을 반려했으면 사유 (수강 확정으로 돌아감) */
  rejected?: { reason: string; at: string };
  /** 구매평 — can: 쓸 수 있음(수업을 들은 뒤) · done: 이미 씀 */
  review?: "can" | "done";
};

export const applications: MyApplication[] = [
  { cat: "단독 특강", title: "퍼스널 컬러 진단 교육", slug: "personal-color", when: "2026.10.31 (토) 10:00", place: "비주얼아카데미 강남 본원", status: "수강 확정", price: 500000, thumb: "", date: "2026-10-31" },
  { cat: "경영 · 컨설팅", title: "창업·경영 컨설팅", slug: "startup-consulting", when: "2026.10.28 (수) 10:00", place: "비주얼아카데미 강남 본원", status: "입금 대기", price: 450000, thumb: "t2", date: "2026-10-28" },
  { cat: "단독 특강", title: "업스타일 실전반", when: "2026.11.07 (토) 10:00", place: "비주얼아카데미 강남 본원", status: "취소 요청", price: 300000, thumb: "t2", date: "2026-11-07", cancelRequest: { reason: "일정 참석 불가", requestedAt: "2026-10-25T10:00:00+09:00" } },
  { cat: "세미나", title: "2026 헤어 트렌드 세미나", when: "2026.09.20 (일) 13:00", place: "비주얼아카데미 강남 본원", status: "수강 완료", price: 80000, thumb: "t3", date: "2026-09-20" },
  { cat: "단독 특강", title: "두피 스케일링 심화반", when: "2026.08.11 (화) 10:00", place: "비주얼아카데미 강남 본원", status: "신청 취소", price: 350000, thumb: "t4", date: "2026-08-11", refunded: true },
];

export type MyPaymentStatus = "결제완료" | "입금 대기" | "부분환불" | "환불완료";

export type MyPayment = {
  date: string;
  item: string;
  method: string;
  status: MyPaymentStatus;
  amount: number;
  taxType: TaxType;
  /** 토스 영수증 주소 (실제 결제만) */
  receiptUrl?: string;
  /** 세금계산서 신청용 (실제 결제만) */
  orderId?: string;
  invoice?: { state: "신청" | "발행"; email: string; ntsConfirmNum?: string };
};

export const myPayments: MyPayment[] = [
  { date: "2026.10.01", item: "퍼스널 컬러 진단 교육", method: "신용카드", status: "결제완료", amount: 500000, taxType: "taxable" },
  { date: "2026.10.12", item: "창업·경영 컨설팅", method: "무통장입금", status: "입금 대기", amount: 450000, taxType: "taxable" },
  { date: "2026.09.05", item: "2026 헤어 트렌드 세미나", method: "신용카드", status: "결제완료", amount: 80000, taxType: "taxable" },
  { date: "2026.07.28", item: "두피 스케일링 심화반", method: "신용카드", status: "환불완료", amount: 350000, taxType: "taxable" },
];

/** classId 가 있으면 실제 수강권 — /mypage/courses/:classId 에서 재생 */
export type MyCourse = { title: string; meta: string; pct: number; /** 표시용 기한 (2027.06.20) — 기한 없음(무제한)이면 빈 값 */ expiry: string; thumb: string; /** 강의에 등록된 썸네일 이미지 주소 — 없으면 앞 글자 */ img?: string; done: boolean; classId?: number; /** 수강기한 (YYYY-MM-DD) — 남은 일수·기간 종료 표시 */ expiresAt?: string };

export const myCourses: MyCourse[] = [
  { title: "월 2000플랜 (온라인)", meta: "9개월 수강권 · 총 6강 중 3강 완료", pct: 50, expiry: "2027.06.20", thumb: "", done: false, expiresAt: "2027-06-20" },
  { title: "기초 모발 과학 (온라인)", meta: "6개월 수강권 · 총 8강 중 8강 완료", pct: 100, expiry: "2026.12.02", thumb: "t2", done: true, expiresAt: "2026-12-02" },
];

/** 취소·환불 사유 선택지 (선택한 사유 + 추가 메모를 취소 신청 사유로 보낸다) */
export const CLAIM_REASONS = ["단순 변심", "일정 참석 불가", "중복 결제", "기타"] as const;

export const MY_TABS = [
  { key: "apply", label: "수강 내역" },
  { key: "pay", label: "결제 내역" },
  { key: "online", label: "온라인 수강" },
  { key: "claim", label: "취소·환불" },
  { key: "info", label: "내 정보" },
] as const;

/* ── 마이페이지 표시 규칙 (실제 페이지 · 디자인 모드 미리보기 공용) ── */

/** 오프라인 수업 환불 비율 — 7일 전 100% · 6~4일 전 90% · 3~1일 전 50% · 당일 0% */
export function refundRate(daysLeft: number): number {
  return daysLeft >= 7 ? 100 : daysLeft >= 4 ? 90 : daysLeft >= 1 ? 50 : 0;
}

/** 수강 내역 카드 뱃지 [글자, 클래스] */
export function appBadge(a: MyApplication): [string, string] {
  switch (a.status) {
    case "신청 취소": return [a.refunded ? "환불 완료" : "신청 취소", "badge-red"];
    case "취소 요청": return ["취소·환불 접수", "badge-amber"];
    case "입금 대기": return ["입금 대기", "badge-amber"];
    case "수강 완료": return ["수강 완료", "badge-line"];
    default: {
      if (a.online || !a.date) return ["결제 완료", "badge-mint"];
      const d = dday(a.date);
      if (d === 0) return ["오늘 수업", "badge-amber"];
      return [d > 0 ? `결제 완료 · D-${d}` : "결제 완료", "badge-mint"];
    }
  }
}

/** 수강 내역 카드 아래 안내 줄 (없으면 빈 문자열) */
export function appNotice(a: MyApplication): string {
  if (a.status === "신청 취소") return a.refunded ? "환불이 완료됐어요. 결제수단으로 돌려드렸어요." : "";
  if (a.status === "취소 요청") return "취소·환불 신청이 접수됐어요. 관리자 확인 후 승인해 드려요.";
  if (a.rejected && a.status === "수강 확정") return `취소·환불 신청이 반려됐어요 · 사유: ${a.rejected.reason} (문의는 카카오채널로 남겨 주세요)`;
  if (a.status === "입금 대기") return "입금이 확인되면 신청이 확정돼요. 기한 안에 입금하지 않으면 자동으로 취소돼요.";
  return "";
}

/** 수강 내역 탭에 보일 신청 — 수강이 시작된 온라인 강의는 온라인 수강 탭에서 보여준다 */
export const showInApply = (a: MyApplication) => !(a.online && (a.status === "수강 확정" || a.status === "수강 완료"));

/**
 * 취소·환불 탭에서 고를 수 있는지 — 입금 대기·수강 확정만 대상.
 * ok=false 면 목록에 보이되 선택할 수 없다. 실제 환불 금액은 관리자가 확인 후 정한다.
 */
export function claimInfo(a: MyApplication, courses: MyCourse[]): { ok: boolean; note: string } | null {
  if (a.status === "입금 대기") return { ok: true, note: "입금 전이라 신청하면 바로 취소돼요" };
  if (a.status !== "수강 확정") return null;
  if (a.price === 0) return { ok: true, note: "무료 신청이라 바로 취소돼요" };
  if (a.online) {
    const watched = courses.some((c) => c.classId != null && c.classId === a.classId && c.pct > 0);
    return watched ? { ok: false, note: "영상을 시청해 환불이 어려워요" } : { ok: true, note: "시청 전 · 전액 환불 대상" };
  }
  if (!a.date) return { ok: true, note: "환불 비율은 관리자 확인 후 안내드려요" };
  const d = dday(a.date);
  if (d <= 0) return { ok: false, note: d === 0 ? "수업 당일이라 환불이 어려워요" : "이미 지난 수업이에요" };
  return { ok: true, note: `수업 ${d}일 전 · 예상 환불 ${refundRate(d)}%` };
}
