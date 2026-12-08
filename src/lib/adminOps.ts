import "server-only";
import { dayDiff, kstToday } from "./opsStatus";
import { refundRate } from "./refundRule";
import { getAdminSupabase } from "./supabase/admin";
import { serviceRoleConfigured } from "./supabase/env";
import { readAll } from "./readAll";

/*
 * 관리자 수강 운영 화면(신청자 목록 · 개설 알림 · 환불·취소 처리 · 수강 관리)용 읽기 전용 조회.
 * 쓰기는 하지 않는다. Supabase 키가 없으면(로컬) 빈 목록을 돌려준다.
 */

export type OpsOrder = {
  id: string;
  orderNo: string;
  classId: number;
  className: string;
  online: boolean;
  /** 오프라인 강의일 YYYY-MM-DD (없으면 일정 미정) */
  classDate: string | null;
  months: number | null;
  name: string;
  phone: string;
  email: string;
  shop: string;
  option: string | null;
  /** orders.status — 입금대기 · 수강확정 · 수강완료 · 취소신청 · 신청취소 */
  status: string;
  amount: number;
  source: string;
  method: string;
  /** payments.status — 결제완료 · 부분환불 · 환불완료 · 입금대기 · 실패 (결제 기록이 없으면 null) */
  payStatus: string | null;
  refunded: number;
  refundedAt: string | null;
  /** 가상계좌 입금 기한 (KST YYYY-MM-DD HH:mm) */
  vbankDue: string | null;
  /** 신청(주문 생성) 시각 KST */
  appliedAt: string;
  paidAt: string | null;
  /** 온라인 시청 끝나는 날 KST YYYY-MM-DD (enrollments.expires_at, 무제한이면 null) */
  expiresAt: string | null;
  hasEnrollment: boolean;
  /** 영상을 한 번이라도 재생했는지 (enrollments.started_at) */
  watchStarted: boolean;
  /** 마이페이지 취소 요청 (orders.cancel_request) — state: 확인 대기·승인·반려 */
  cancelRequest: { reason: string; requestedAt: string; state: "pending" | "approved" | "rejected"; rejectReason: string; handledAt: string | null; handledBy: string } | null;
  /** 담당자 체크 (orders.ops) — 체크한 시각 KST · 담당자 */
  ops: { sheet_done?: { at: string; by: string }; notice_sent?: { at: string; by: string } };
  /** 정산에서 뺀 건 */
  excludeFromSettle: boolean;
  /** 주문 수정 이력 수 */
  editCount: number;
};

export type ClaimState = "wait" | "done" | "rejected" | "other";
export type Claim = OpsOrder & {
  state: ClaimState;
  /** 사이트 환불 규정으로 계산한 금액 (계산할 수 없으면 amount = null) */
  rule: { text: string; amount: number | null };
};

export type AlertPerson = { name: string; phone: string; requestedAt: string; notifiedAt: string | null };
export type AlertGroup = {
  classId: number;
  className: string;
  classType: string;
  classDate: string | null;
  people: AlertPerson[];
  notified: number;
};

const kstIso = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString();
const kstStamp = (iso: string) => {
  const k = kstIso(iso);
  return `${k.slice(0, 10)} ${k.slice(11, 16)}`;
};
const kstDate = (iso: string) => kstIso(iso).slice(0, 10);
/** PostgREST 는 1:1 관계를 객체로, 1:N 관계를 배열로 준다 — 둘 다 받아 첫 번째만 */
const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

type OrderRow = {
  id: string;
  order_no: string;
  profile_id: string;
  class_id: number;
  status: string;
  amount: number;
  source: string;
  option_label: string | null;
  applicant: Record<string, string> | null;
  cancel_request: { reason?: string; requestedAt?: string; state?: string; rejectReason?: string; handledAt?: string; handledBy?: string } | null;
  ops: Record<string, { at: string; by: string }> | null;
  edits: unknown[] | null;
  exclude_from_settle: boolean | null;
  created_at: string;
  classes: { name: string; type: string; date: string | null; months: number | null } | null;
  payments:
    | { method: string | null; status: string; refund: { amount?: number; refundedAt?: string } | null; paid_at: string | null; virtual_account: { dueDate?: string } | null }[]
    | { method: string | null; status: string; refund: { amount?: number; refundedAt?: string } | null; paid_at: string | null; virtual_account: { dueDate?: string } | null }
    | null;
};
type EnrollmentRow = { profile_id: string; class_id: number; expires_at: string | null; started_at: string | null };

/** 결제창에서 나간 건(결제대기·승인중)을 뺀 모든 주문 — 최근 신청순 */
export async function getOpsOrders(): Promise<OpsOrder[]> {
  if (!serviceRoleConfigured()) return [];
  const db = getAdminSupabase();
  const rows = await readAll<OrderRow>(
    (from, to) =>
      db
        .from("orders")
        .select(
          "id, order_no, profile_id, class_id, status, amount, source, option_label, applicant, cancel_request, ops, edits, exclude_from_settle, created_at, classes(name, type, date, months), payments(method, status, refund, paid_at, virtual_account)",
        )
        .not("status", "in", "(결제대기,승인중)")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    "주문",
  );

  /* 온라인 수강권 — 재결제하면 enrollments.order_id 가 새 주문으로 바뀌므로 (회원, 강의)로 찾는다 */
  const onlineIds = [...new Set(rows.filter((r) => r.classes?.type === "online").map((r) => r.class_id))];
  const enrollments = new Map<string, EnrollmentRow>();
  if (onlineIds.length) {
    const en = await readAll<EnrollmentRow>(
      (from, to) => db.from("enrollments").select("profile_id, class_id, expires_at, started_at").in("class_id", onlineIds).order("id").range(from, to),
      "수강권",
    );
    for (const e of en) enrollments.set(`${e.profile_id}:${e.class_id}`, e);
  }

  return rows.map((o) => {
    const pay = one(o.payments);
    const online = o.classes?.type === "online";
    const en = online ? enrollments.get(`${o.profile_id}:${o.class_id}`) : undefined;
    const cr = o.cancel_request;
    return {
      id: o.id,
      orderNo: o.order_no,
      classId: o.class_id,
      className: o.classes?.name ?? "(삭제된 강의)",
      online,
      classDate: o.classes?.date ?? null,
      months: o.classes?.months ?? null,
      name: o.applicant?.name ?? "",
      phone: o.applicant?.phone ?? "",
      email: o.applicant?.email ?? "",
      shop: o.applicant?.shop ?? "",
      option: o.option_label,
      status: o.status,
      amount: o.amount,
      source: o.source,
      method: pay?.method ?? (o.amount === 0 ? "무료" : "-"),
      payStatus: pay?.status ?? null,
      refunded: pay?.refund?.amount ?? 0,
      refundedAt: pay?.refund?.refundedAt ? kstStamp(pay.refund.refundedAt) : null,
      vbankDue: pay?.status === "입금대기" && pay.virtual_account?.dueDate ? kstStamp(pay.virtual_account.dueDate) : null,
      appliedAt: kstStamp(o.created_at),
      paidAt: pay?.paid_at ? kstStamp(pay.paid_at) : null,
      expiresAt: en?.expires_at ? kstDate(en.expires_at) : null,
      hasEnrollment: Boolean(en),
      watchStarted: Boolean(en?.started_at),
      cancelRequest: cr
        ? {
            reason: cr.reason ?? "",
            requestedAt: cr.requestedAt ? kstStamp(cr.requestedAt) : "",
            state: cr.state === "rejected" ? "rejected" : cr.state === "approved" || o.status === "신청취소" ? "approved" : "pending",
            rejectReason: cr.rejectReason ?? "",
            handledAt: cr.handledAt ? kstStamp(cr.handledAt) : null,
            handledBy: cr.handledBy ?? "",
          }
        : null,
      ops: Object.fromEntries(Object.entries(o.ops ?? {}).map(([k, v]) => [k, { at: kstStamp(v.at), by: v.by }])),
      excludeFromSettle: Boolean(o.exclude_from_settle),
      editCount: o.edits?.length ?? 0,
    };
  });
}

/** 사이트 환불 규정으로 본 금액 — 오프라인은 '취소 요청한 날' 기준 강의일까지 남은 날로 계산 */
export function claimRule(o: OpsOrder): Claim["rule"] {
  const payable = Math.max(0, o.amount - o.refunded);
  if (o.amount === 0) return { text: "무료 신청 · 환불할 금액 없음", amount: null };
  if (o.online) return o.watchStarted ? { text: "영상을 본 수강 · 환불 불가", amount: 0 } : { text: "시청 전 · 전액 환불", amount: payable };
  if (!o.classDate) return { text: "강의일 미정 · 규정 계산 없음", amount: null };
  const base = o.cancelRequest?.requestedAt.slice(0, 10) || kstToday();
  const d = dayDiff(o.classDate, base);
  if (d < 0) return { text: "이미 지난 강의 · 환불 불가", amount: 0 };
  const k = refundRate(d);
  if (k === 0) return { text: "강의 당일 신청 · 환불 불가", amount: 0 };
  return { text: `강의 ${d}일 전 신청 · ${k}% 환불`, amount: Math.round((payable * k) / 100) };
}

/**
 * 환불·취소 신청 = 마이페이지에서 남긴 취소 요청(cancel_request)이 있는 주문.
 * - 취소신청: 확인 대기
 * - 신청취소: 처리 완료 (결제 내역·환불에서 환불하면 신청취소로 바뀐다)
 * - 반려: 관리자가 반려해 수강확정으로 되돌린 건 (cancel_request.state='rejected')
 * - 그 밖: 0014 이전에 상태가 바뀐 건
 */
export async function getClaims(): Promise<Claim[]> {
  const orders = await getOpsOrders();
  return orders
    .filter((o) => o.cancelRequest || o.status === "취소신청")
    .map((o) => ({
      ...o,
      state: (o.status === "취소신청" ? "wait" : o.status === "신청취소" ? "done" : o.cancelRequest?.state === "rejected" ? "rejected" : "other") as ClaimState,
      rule: claimRule(o),
    }))
    .sort((a, b) => (b.cancelRequest?.requestedAt ?? b.appliedAt).localeCompare(a.cancelRequest?.requestedAt ?? a.appliedAt));
}

type AlertRow = {
  class_id: number;
  phone: string;
  created_at: string;
  notified_at: string | null;
  profiles: { name: string | null } | { name: string | null }[] | null;
  classes: { name: string; type: string; date: string | null } | { name: string; type: string; date: string | null }[] | null;
};

/** 개설 알림 신청 — 강의별로 묶어서, 최근 신청이 들어온 강의부터 */
export async function getAlertGroups(): Promise<AlertGroup[]> {
  if (!serviceRoleConfigured()) return [];
  const db = getAdminSupabase();
  const data = await readAll<AlertRow>(
    (from, to) =>
      db
        .from("waitlist_alerts")
        .select("class_id, phone, created_at, notified_at, profiles(name), classes(name, type, date)")
        .order("created_at", { ascending: true })
        .order("id")
        .range(from, to),
    "개설 알림",
  );
  const groups = new Map<number, AlertGroup & { last: string }>();
  for (const a of data) {
    const c = one(a.classes);
    let g = groups.get(a.class_id);
    if (!g) {
      g = { classId: a.class_id, className: c?.name ?? "(삭제된 강의)", classType: c?.type ?? "", classDate: c?.date ?? null, people: [], notified: 0, last: a.created_at };
      groups.set(a.class_id, g);
    }
    g.people.push({ name: one(a.profiles)?.name ?? "", phone: a.phone, requestedAt: kstStamp(a.created_at), notifiedAt: a.notified_at ? kstStamp(a.notified_at) : null });
    if (a.notified_at) g.notified += 1;
    if (a.created_at > g.last) g.last = a.created_at;
  }
  return [...groups.values()]
    .sort((a, b) => b.last.localeCompare(a.last))
    .map((g) => ({ classId: g.classId, className: g.className, classType: g.classType, classDate: g.classDate, people: g.people, notified: g.notified }));
}
