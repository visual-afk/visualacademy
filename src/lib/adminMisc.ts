import "server-only";
import { getAdminSupabase } from "./supabase/admin";
import { serviceRoleConfigured } from "./supabase/env";

/*
 * 관리자 — 정산 · 회원 관리 (읽기 전용 조회만).
 * Supabase 키가 없는 로컬에서는 빈 목록을 돌려줘서 빈 상태 화면이 그려진다.
 * 포인트 · 직접 그룹 · 이용 제한 · 관리자 메모는 DB 에 아직 없다 (백엔드 요청 목록 참고).
 */

/** UTC ISO → KST 날짜 YYYY-MM-DD */
const kstDay = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);

/* Supabase 는 한 번에 1000행까지만 준다 — 끝까지 나눠 읽는다 */
const PAGE = 1000;
async function readAll<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await fetchPage(from, from + PAGE - 1);
    if (error) throw new Error(`${what} 조회 실패: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

type PaymentPart = { amount: number; status: string; method: string | null; refund: { amount?: number } | null; paid_at: string | null; created_at: string };
const PAID = ["결제완료", "부분환불", "환불완료"];

/** 주문에 붙은 결제 중 실제로 돈이 오간 최근 건 */
function pickPayment(list: PaymentPart[] | null | undefined): PaymentPart | null {
  const ok = (list ?? []).filter((p) => PAID.includes(p.status));
  ok.sort((a, b) => (b.paid_at ?? b.created_at).localeCompare(a.paid_at ?? a.created_at));
  return ok[0] ?? null;
}
const refundedOf = (p: PaymentPart | null) => (!p ? 0 : p.status === "환불완료" ? p.amount : p.status === "부분환불" ? p.refund?.amount ?? 0 : 0);

/* ───────────── 정산 ───────────── */

export type SettleRow = {
  orderNo: string;
  /** 수강완료 = 정산 확정, 수강확정 = 정산 보류(시안의 '수강대기') */
  status: "수강완료" | "수강확정";
  name: string;
  className: string;
  online: boolean;
  /** 결제 금액 */
  amount: number;
  /** 부분환불로 돌려준 금액 */
  refunded: number;
  method: string;
  /** 결제일 (KST, YYYY-MM-DD) — 결제 기록이 없으면 신청일 */
  paidAt: string;
};

/** 수강완료 · 수강확정 주문 + 결제(금액·환불) — 기간 필터는 화면에서 결제일 기준으로 */
export async function getSettleRows(): Promise<SettleRow[]> {
  if (!serviceRoleConfigured()) return [];
  type Row = {
    order_no: string; status: SettleRow["status"]; amount: number; applicant: { name?: string } | null; created_at: string;
    classes: { name: string; type: string } | null; payments: PaymentPart[] | null;
  };
  const db = getAdminSupabase();
  const rows = await readAll<Row>(
    (from, to) =>
      db
        .from("orders")
        .select("order_no, status, amount, applicant, created_at, classes(name, type), payments(amount, status, method, refund, paid_at, created_at)")
        .in("status", ["수강완료", "수강확정"])
        .eq("exclude_from_settle", false) // 테스트 주문 등 '정산에서 빼기' 한 건
        .order("created_at", { ascending: false })
        .range(from, to),
    "정산",
  );
  const out: SettleRow[] = [];
  for (const r of rows) {
    const p = pickPayment(r.payments);
    if (p?.status === "환불완료") continue; // 전액 환불된 건은 정산에 넣지 않는다
    const amount = p ? p.amount : r.amount;
    if (!amount) continue; // 무료 신청은 판매 금액이 없다
    out.push({
      orderNo: r.order_no,
      status: r.status,
      name: r.applicant?.name || "-",
      className: r.classes?.name ?? "-",
      online: r.classes?.type === "online",
      amount,
      refunded: refundedOf(p),
      method: p?.method ?? "결제 기록 없음",
      paidAt: kstDay(p?.paid_at ?? p?.created_at ?? r.created_at),
    });
  }
  return out;
}

/* ───────────── 회원 ───────────── */

export type MemberOrder = {
  orderNo: string;
  className: string;
  online: boolean;
  /** orders.status 그대로 (입금대기·수강확정·수강완료·취소신청·신청취소) */
  status: string;
  amount: number;
  refunded: number;
  at: string;
};
export type MemberGroup = {
  /** 온라인 강의 = 강의 그룹 */
  name: string;
  /** 시청 마감일 (KST, YYYY-MM-DD). null = 기한 없음 */
  until: string | null;
  ended: boolean;
  /** 결제(order) · 관리자 지급(admin) · 아임웹 이전(imweb) */
  source: string;
  since: string;
};
export type Member = {
  id: string;
  name: string;
  phone: string;
  email: string;
  shop: string;
  joined: string;
  orders: MemberOrder[];
  groups: MemberGroup[];
  /** 적립금 잔액 */
  points: number;
  /** 지금 걸린 이용 제한 (없으면 null) */
  restriction: { login: boolean; apply: boolean; write: boolean; watch: boolean; reason: string; until: string | null } | null;
  memo: string;
  /** 직접 그룹 id */
  manualGroups: number[];
};
export type ManualGroup = { id: number; name: string };

/** 가입 회원 + 회원별 수강·결제 내역 + 온라인 수강권한(강의 그룹) */
export async function getMembers(): Promise<Member[]> {
  if (!serviceRoleConfigured()) return [];
  const db = getAdminSupabase();
  type P = { id: string; name: string | null; phone: string | null; email: string | null; shop: string | null; created_at: string; admin_memo: string | null };
  type R = { profile_id: string; login: boolean; apply: boolean; write: boolean; watch: boolean; reason: string | null; until: string | null };
  type O = { profile_id: string; order_no: string; status: string; amount: number; created_at: string; classes: { name: string; type: string } | null; payments: PaymentPart[] | null };
  type E = { profile_id: string; expires_at: string | null; source: string | null; created_at: string; classes: { name: string } | null };
  const [profiles, orders, enrolls, pts, rests, gms] = await Promise.all([
    readAll<P>((f, t) => db.from("profiles").select("id, name, phone, email, shop, created_at, admin_memo").order("created_at", { ascending: false }).range(f, t), "회원"),
    readAll<O>(
      (f, t) =>
        db
          .from("orders")
          .select("profile_id, order_no, status, amount, created_at, classes(name, type), payments(amount, status, method, refund, paid_at, created_at)")
          .not("status", "in", "(결제대기,승인중)") // 결제창에서 나간 건은 구매가 아니다
          .order("created_at", { ascending: false })
          .range(f, t),
      "회원 주문",
    ),
    readAll<E>((f, t) => db.from("enrollments").select("profile_id, expires_at, source, created_at, classes(name)").order("created_at", { ascending: false }).range(f, t), "수강권한"),
    readAll<{ profile_id: string; balance: number }>((f, t) => db.from("profile_points").select("profile_id, balance").range(f, t), "적립금"),
    readAll<R>((f, t) => db.from("member_restrictions").select("profile_id, login, apply, write, watch, reason, until").range(f, t), "이용 제한"),
    readAll<{ group_id: number; profile_id: string }>((f, t) => db.from("member_group_members").select("group_id, profile_id").range(f, t), "직접 그룹"),
  ]);
  const ptsBy = new Map(pts.map((x) => [x.profile_id, x.balance]));
  const today = kstDay(new Date().toISOString());
  const restBy = new Map(
    rests
      .filter((r) => (r.login || r.apply || r.write || r.watch) && !(r.until && r.until < today))
      .map((r) => [r.profile_id, { login: r.login, apply: r.apply, write: r.write, watch: r.watch, reason: r.reason ?? "", until: r.until }]),
  );
  const gmBy = new Map<string, number[]>();
  for (const g of gms) gmBy.set(g.profile_id, [...(gmBy.get(g.profile_id) ?? []), g.group_id]);

  const byOrder = new Map<string, MemberOrder[]>();
  for (const o of orders) {
    const p = pickPayment(o.payments);
    const list = byOrder.get(o.profile_id) ?? [];
    list.push({
      orderNo: o.order_no,
      className: o.classes?.name ?? "-",
      online: o.classes?.type === "online",
      status: o.status,
      amount: p ? p.amount : o.amount,
      refunded: refundedOf(p),
      at: kstDay(o.created_at),
    });
    byOrder.set(o.profile_id, list);
  }
  const now = Date.now();
  const byGroup = new Map<string, MemberGroup[]>();
  for (const e of enrolls) {
    const list = byGroup.get(e.profile_id) ?? [];
    list.push({
      name: e.classes?.name ?? "-",
      until: e.expires_at ? kstDay(e.expires_at) : null,
      ended: !!e.expires_at && new Date(e.expires_at).getTime() < now,
      source: e.source ?? "order",
      since: kstDay(e.created_at),
    });
    byGroup.set(e.profile_id, list);
  }
  return profiles.map((p) => ({
    id: p.id,
    name: p.name || "(이름 없음)",
    phone: p.phone ?? "",
    email: p.email ?? "",
    shop: p.shop ?? "",
    joined: kstDay(p.created_at),
    orders: byOrder.get(p.id) ?? [],
    groups: byGroup.get(p.id) ?? [],
    points: ptsBy.get(p.id) ?? 0,
    restriction: restBy.get(p.id) ?? null,
    memo: p.admin_memo ?? "",
    manualGroups: gmBy.get(p.id) ?? [],
  }));
}

/** 직접 그룹 목록 */
export async function getManualGroups(): Promise<ManualGroup[]> {
  if (!serviceRoleConfigured()) return [];
  const { data } = await getAdminSupabase().from("member_groups").select("id, name").order("created_at");
  return (data ?? []) as ManualGroup[];
}
