/* 마이페이지 데이터 (서버 전용) — 로그인한 회원의 신청·결제·온라인 수강권한 */
import type { ApplicationStatus, MyApplication, MyCourse, MyPayment, MyPaymentStatus } from "@/data/mypage";
import { fullDate } from "./format";
import { CATEGORY_LABELS } from "./status";
import { getAdminSupabase } from "./supabase/admin";
import type { InvoiceRecord, TaxType } from "./types";

const APP_STATUS: Record<string, ApplicationStatus> = {
  수강확정: "수강 확정", 입금대기: "입금 대기", 수강완료: "수강 완료", 취소신청: "취소 요청", 신청취소: "신청 취소",
};
const PAY_STATUS: Record<string, MyPaymentStatus> = { 결제완료: "결제완료", 입금대기: "입금 대기", 부분환불: "부분환불", 환불완료: "환불완료" };

const dot = (iso: string) => iso.slice(0, 10).replace(/-/g, ".");

type Row = {
  id: string; status: string; amount: number; created_at: string; session_date: string | null; cancel_request: { reason?: string; requestedAt?: string; state?: string; rejectReason?: string; handledAt?: string } | null;
  classes: { id: number; slug: string; name: string; cat: string; date: string | null; time: string | null; place: string | null; type: string; tax_type: TaxType; draft: boolean };
  payments: { method: string | null; status: string; amount: number; paid_at: string | null; created_at: string; raw: { receipt?: { url?: string } } | null; invoice: InvoiceRecord | null }[];
};

export async function getMyPageData(profileId: string): Promise<{ applications: MyApplication[]; payments: MyPayment[]; courses: MyCourse[]; points: number }> {
  const db = getAdminSupabase();
  const { data: rows } = await db
    .from("orders")
    .select("id, status, amount, created_at, cancel_request, session_date, classes(id, slug, name, cat, date, time, place, type, tax_type, draft), payments(method, status, amount, paid_at, created_at, raw, invoice)")
    .eq("profile_id", profileId)
    .not("status", "in", "(결제대기,승인중)") // 결제를 끝내지 않은 주문은 보여주지 않는다
    .order("created_at", { ascending: false });

  const orders = (rows ?? []) as unknown as Row[];
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

  /* 구매평 — 이미 쓴 주문 · 영상을 재생한 온라인 강의 · 적립금 잔액 */
  const [{ data: written }, { data: started }, { data: pts }] = await Promise.all([
    db.from("reviews").select("order_id").eq("profile_id", profileId),
    db.from("enrollments").select("class_id").eq("profile_id", profileId).not("started_at", "is", null),
    db.from("profile_points").select("balance").eq("profile_id", profileId).maybeSingle(),
  ]);
  const reviewed = new Set((written ?? []).map((r) => r.order_id as string));
  const watched = new Set((started ?? []).map((e) => e.class_id as number));
  const canReview = (o: Row) => {
    if (!["수강확정", "수강완료"].includes(o.status)) return false;
    if (o.classes.type === "online") return watched.has(o.classes.id);
    const day = o.session_date ?? o.classes.date;
    return o.status === "수강완료" || Boolean(day && day < today);
  };

  const applications: MyApplication[] = orders.map((o) => {
    const c = o.classes;
    let status = APP_STATUS[o.status] ?? "입금 대기";
    // 오프라인 수업은 개강일이 지나면 수강 완료로 보여준다
    if (status === "수강 확정" && c.type !== "online" && c.date && c.date < today) status = "수강 완료";
    return {
      orderId: o.id,
      cat: CATEGORY_LABELS[c.cat] ?? c.cat,
      title: c.name,
      slug: c.draft ? undefined : c.slug,
      when: c.type === "online" ? "온라인 · 상시 수강" : c.date ? `${fullDate(c.date)}${c.time ? ` ${c.time.split("~")[0]}` : ""}` : "일정 미정",
      place: c.type === "online" ? "온라인" : `비주얼아카데미 ${c.place ?? ""}`.trim(),
      status,
      price: o.amount,
      thumb: "",
      online: c.type === "online",
      date: c.date ?? undefined,
      classId: c.id,
      refunded: o.payments.some((p) => p.status === "환불완료" || p.status === "부분환불"),
      cancelRequest: o.cancel_request?.requestedAt ? { reason: o.cancel_request.reason ?? "", requestedAt: o.cancel_request.requestedAt } : undefined,
      ...(reviewed.has(o.id) ? { review: "done" as const } : canReview(o) ? { review: "can" as const } : {}),
      rejected: o.cancel_request?.state === "rejected" ? { reason: o.cancel_request.rejectReason ?? "", at: o.cancel_request.handledAt ?? "" } : undefined,
    };
  });

  const payments: MyPayment[] = orders.flatMap((o) =>
    o.payments
      .filter((p) => PAY_STATUS[p.status])
      .map((p) => ({
        date: dot(p.paid_at ?? p.created_at),
        item: o.classes.name,
        method: p.method ?? "-",
        status: PAY_STATUS[p.status],
        amount: p.amount,
        taxType: o.classes.tax_type,
        receiptUrl: p.raw?.receipt?.url,
        orderId: o.id,
        ...(p.invoice && !p.invoice.canceled
          ? { invoice: { state: p.invoice.mgtKey ? ("발행" as const) : ("신청" as const), email: p.invoice.email, ntsConfirmNum: p.invoice.ntsConfirmNum } }
          : {}),
      })),
  );

  const { data: ens } = await db
    .from("enrollments")
    .select("class_id, progress, expires_at, classes(name, months, class_contents(thumbnail_url))")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false });
  type EnRow = {
    class_id: number; progress: number; expires_at: string | null;
    classes: { name: string; months: number | null; class_contents: { thumbnail_url: string | null } | { thumbnail_url: string | null }[] | null };
  };
  const courses: MyCourse[] = ((ens ?? []) as unknown as EnRow[]).map((e) => {
    const cc = e.classes.class_contents;
    const img = (Array.isArray(cc) ? cc[0] : cc)?.thumbnail_url ?? undefined;
    return {
      classId: e.class_id,
      title: e.classes.name,
      meta: e.classes.months ? `${e.classes.months}개월 수강권` : "수강권",
      pct: e.progress,
      // 기한 없음(관리자가 '무제한'으로 준 수강권)은 빈 값 → 화면에서 기한 줄을 숨긴다
      expiry: e.expires_at ? dot(e.expires_at) : "",
      expiresAt: e.expires_at ? e.expires_at.slice(0, 10) : undefined,
      thumb: "",
      ...(img ? { img } : {}),
      done: e.progress >= 100,
    };
  });

  return { applications, payments, courses, points: pts?.balance ?? 0 };
}
