/*
 * 데이터 접근 레이어 (서버 전용) — Supabase 에서 읽는다.
 * Supabase 키가 아직 없으면 src/data 목업을 그대로 돌려줘서 화면 확인은 계속 할 수 있다.
 * 브라우저 컴포넌트는 이 파일을 import 하지 말고, 서버 page 에서 조회해 props 로 받는다.
 */
import { CLASS_ALIASES, classes as seedClasses } from "@/data/classes";
import { inquiries as mockInquiries } from "@/data/inquiries";
import { instructors as mockInstructors } from "@/data/instructors";
import { payments as mockPayments } from "@/data/payments";
import { getAdminSupabase } from "./supabase/admin";
import { parseDate, today } from "./format";
import { serviceRoleConfigured } from "./supabase/env";
import type { AcademyClass, ClassDetail, Inquiry, InquirySource, InquiryTopic, InquiryType, Instructor, Payment } from "./types";

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getClassDetail } from "./classes";

export { getClassDetail, refundPolicy } from "./classes";

/*
 * 목업 개강일은 2026-10-14를 '오늘'로 두고 정해둔 값이다. 날짜가 지나도 모집중·마감임박 등
 * 설계한 상태가 그대로 보이도록, 지난 날수만큼 개강일을 함께 미룬다. (Supabase 키가 없을 때만)
 */
const MOCK_TODAY = "2026-10-14";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let shifted: { day: string; list: AcademyClass[] } | null = null;

/*
 * 로컬 미리보기: scripts/build-local-preview.ts 가 아임웹에서 받아 둔 실제 클래스(.local-preview/classes.json)가 있으면
 * 목업 대신 그걸 보여준다. 키가 있으면(serviceRoleConfigured) 이 함수는 불리지 않는다.
 */
let localPreview: AcademyClass[] | null | undefined;
function localPreviewClasses(): AcademyClass[] | null {
  if (localPreview !== undefined) return localPreview;
  const file = join(process.cwd(), ".local-preview", "classes.json");
  if (!existsSync(file)) return (localPreview = null);
  const list = JSON.parse(readFileSync(file, "utf8")) as AcademyClass[];
  return (localPreview = list.map((c) => (c.detail ? { ...c, detail: { ...getClassDetail({ ...c, detail: undefined }), ...c.detail } } : c)));
}

function mockClasses(): AcademyClass[] {
  const local = localPreviewClasses();
  if (local) return local;
  const t = today();
  const day = iso(t);
  if (shifted?.day === day) return shifted.list;
  const offset = Math.max(0, Math.round((t.getTime() - parseDate(MOCK_TODAY).getTime()) / 86400000));
  const list = seedClasses.map((c) => {
    if (!c.date || offset === 0) return c;
    const d = parseDate(c.date);
    d.setDate(d.getDate() + offset);
    return { ...c, date: iso(d) };
  });
  shifted = { day, list };
  return list;
}

/** class_with_counts view 한 행 (snake_case) */
type ClassRow = {
  id: number; slug: string; name: string; cat: AcademyClass["cat"]; field: AcademyClass["field"]; target: AcademyClass["target"];
  type: AcademyClass["type"]; day: string | null; time: string | null; place: string | null; date: string | null;
  capacity: number | null; applied: number | null; price: number | null; tax_type: AcademyClass["taxType"];
  price_options?: AcademyClass["options"] | null;
  sale_price?: number | null; sale_from?: string | null; sale_until?: string | null; sale_label?: string | null;
  cert: boolean; noob: boolean; step: AcademyClass["step"]; level: AcademyClass["level"] | null; summary: string;
  weeks: number | null; months: number | null; manual_end: boolean; draft: boolean; sale_status?: "on" | "soldout" | "hidden";
  detail: Partial<ClassDetail> | null; thumbnail_url: string | null; banner_url: string | null; detail_image_url: string | null;
};

function rowToClass(r: ClassRow): AcademyClass {
  const base: AcademyClass = {
    id: r.id, slug: r.slug, name: r.name, cat: r.cat, field: r.field, target: r.target,
    day: r.day, time: r.time, place: r.place, date: r.date, capacity: r.capacity,
    // 개설 예정(upcoming)은 신청 인원 개념이 없어 목업처럼 null 로 둔다
    applied: r.type === "upcoming" && !r.applied ? null : r.applied,
    price: r.price, ...(r.price_options?.length ? { options: r.price_options } : {}),
    ...(r.sale_price != null && r.sale_until
      ? { sale: { price: r.sale_price, until: r.sale_until, ...(r.sale_from ? { from: r.sale_from } : {}), ...(r.sale_label ? { label: r.sale_label } : {}) } }
      : {}),
    type: r.type, cert: r.cert, noob: r.noob, step: r.step,
    ...(r.level ? { level: r.level } : {}),
    taxType: r.tax_type, summary: r.summary,
    ...(r.weeks ? { weeks: r.weeks } : {}),
    ...(r.months ? { months: r.months } : {}),
    ...(r.manual_end ? { manualEnd: true } : {}),
    ...(r.draft ? { draft: true } : {}),
    ...(r.sale_status && r.sale_status !== "on" ? { saleStatus: r.sale_status } : {}),
  };
  const images = {
    ...(r.thumbnail_url ? { thumb: r.thumbnail_url } : {}),
    ...(r.banner_url ? { banner: r.banner_url } : {}),
    ...(r.detail_image_url ? { detail: r.detail_image_url } : {}),
  };
  if (Object.keys(images).length) base.images = images;
  // 관리자가 일부 항목(이런 분께·준비물)만 저장한 상세는 기본 상세 위에 덮어 완성한다
  const saved = r.detail ?? {};
  if (Object.keys(saved).length || r.detail_image_url) {
    base.detail = { ...getClassDetail(base), ...saved, ...(r.detail_image_url ? { detailImage: r.detail_image_url } : {}) };
  }
  return base;
}

/** GET /api/classes — 고객 화면은 임시저장(draft) 클래스를 빼고, 관리자는 includeDraft */
export async function getClasses(opts: { includeDraft?: boolean } = {}): Promise<AcademyClass[]> {
  if (!serviceRoleConfigured()) return mockClasses();
  let q = getAdminSupabase().from("class_with_counts").select("*").order("sort_order").order("id");
  if (!opts.includeDraft) q = q.eq("draft", false);
  const { data, error } = await q;
  if (error) throw new Error(`클래스 조회 실패: ${error.message}`);
  // 숨김 클래스도 고객 화면에서는 뺀다 (관리자 목록에는 보임)
  return (data as ClassRow[]).filter((r) => opts.includeDraft || r.sale_status !== "hidden").map(rowToClass);
}

/** GET /api/classes/:slug (프로토타입 ?cls=offline|online 별칭 호환) */
export async function getClass(slugOrAlias: string | null | undefined): Promise<AcademyClass | undefined> {
  if (!slugOrAlias) return undefined;
  const slug = CLASS_ALIASES[slugOrAlias] ?? slugOrAlias;
  if (!serviceRoleConfigured()) return mockClasses().find((c) => c.slug === slug);
  const { data, error } = await getAdminSupabase().from("class_with_counts").select("*").eq("slug", slug).eq("draft", false).maybeSingle();
  if (error) throw new Error(`클래스 조회 실패: ${error.message}`);
  return data && (data as ClassRow).sale_status !== "hidden" ? rowToClass(data as ClassRow) : undefined;
}

/** GET /api/admin/classes/:id */
export async function getClassById(id: number): Promise<AcademyClass | undefined> {
  if (!Number.isFinite(id)) return undefined;
  if (!serviceRoleConfigured()) return mockClasses().find((c) => c.id === id);
  const { data, error } = await getAdminSupabase().from("class_with_counts").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`클래스 조회 실패: ${error.message}`);
  return data ? rowToClass(data as ClassRow) : undefined;
}

export async function getInstructors(): Promise<Instructor[]> {
  if (!serviceRoleConfigured()) return mockInstructors;
  const { data, error } = await getAdminSupabase().from("instructors").select("*").order("sort_order");
  if (error) throw new Error(`강사 조회 실패: ${error.message}`);
  return data as Instructor[];
}

const kstStamp = (iso: string) => {
  const k = new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString();
  return `${k.slice(0, 10)} ${k.slice(11, 16)}`;
};

type PaymentRow = {
  method: string | null; amount: number; tax_type: Payment["taxType"]; status: string; approved_no: string | null;
  refund: Payment["refund"] | null; invoice: Payment["invoice"] | null; paid_at: string | null; created_at: string;
  orders: { order_no: string; status: string; applicant: { name: string }; classes: { name: string; cat: Payment["cat"] } };
};

/** GET /api/admin/payments — 결제를 끝낸 건만 (실패·결제창 이탈은 제외), 최근 순 */
export async function getPayments(): Promise<Payment[]> {
  if (!serviceRoleConfigured()) return mockPayments;
  const { data, error } = await getAdminSupabase()
    .from("payments")
    .select("method, amount, tax_type, status, approved_no, refund, invoice, paid_at, created_at, orders(order_no, status, applicant, classes(name, cat))")
    .in("status", ["결제완료", "부분환불", "환불완료", "입금대기"])
    .order("created_at", { ascending: false });
  if (error) throw new Error(`결제 조회 실패: ${error.message}`);
  return ((data ?? []) as unknown as PaymentRow[]).map((r) => ({
    id: r.orders.order_no,
    className: r.orders.classes.name,
    cat: r.orders.classes.cat,
    applicant: r.orders.applicant?.name ?? "-",
    method: r.method ?? "-",
    amount: r.amount,
    taxType: r.tax_type,
    paidAt: kstStamp(r.paid_at ?? r.created_at),
    status: r.status as Payment["status"],
    ...(r.approved_no ? { approvedNo: r.approved_no } : {}),
    ...(r.orders.status === "취소신청" ? { cancelRequested: true } : {}),
    ...(r.refund ? { refund: { ...r.refund, refundedAt: kstStamp(r.refund.refundedAt) } } : {}),
    ...(r.invoice ? { invoice: r.invoice } : {}),
  }));
}

type InquiryRow = {
  id: string; handled: boolean; created_at: string;
  payload: {
    name?: string; shop?: string; phone?: string; type?: string; body?: string; status?: Inquiry["status"]; memo?: string;
    /* 강의 문의 (12.08) — 아직 저장하는 곳이 없어 실제 행에는 없다. 생기면 그대로 읽는다 */
    source?: string; class_name?: string; className?: string; class_id?: string; classId?: string; topic?: string;
    is_private?: boolean; isPrivate?: boolean;
  } | null;
};
const INQUIRY_TYPES: InquiryType[] = ["가맹 개설 문의", "교육 제휴 문의", "기업 단체 교육 문의", "기타"];
const INQUIRY_SOURCES: InquirySource[] = ["class", "kakao", "biz"];
const INQUIRY_TOPICS: InquiryTopic[] = ["수업 내용", "일정·장소", "결제·환불", "준비물", "기타"];

/** GET /api/admin/inquiries — 제휴·가맹 문의함, 최근 순 */
export async function getInquiries(): Promise<Inquiry[]> {
  if (!serviceRoleConfigured()) return mockInquiries;
  const { data, error } = await getAdminSupabase()
    .from("inquiries")
    .select("id, handled, created_at, payload")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`문의 조회 실패: ${error.message}`);
  return ((data ?? []) as InquiryRow[]).map((r) => {
    const p = r.payload ?? {};
    const className = p.class_name || p.className;
    const classId = p.class_id || p.classId;
    const topic = INQUIRY_TOPICS.find((t) => t === p.topic);
    // TODO(backend): 처리 상태(신규/확인중/완료)·메모 컬럼이 아직 없다 — 지금은 handled=완료, 나머지=신규 (docs/backend-todo.md)
    return {
      id: r.id,
      date: kstStamp(r.created_at),
      name: p.name || "-",
      shop: p.shop || "-",
      phone: p.phone || "-",
      type: INQUIRY_TYPES.find((t) => t === p.type) ?? "기타",
      status: p.status ?? (r.handled ? "done" : "new"),
      body: p.body ?? "",
      memo: p.memo ?? "",
      // 지금 들어오는 행은 모두 홈페이지 제휴 문의 폼 → source 가 없으면 '제휴·가맹'
      source: INQUIRY_SOURCES.find((s) => s === p.source) ?? "biz",
      ...(className ? { className } : {}),
      ...(classId ? { classId } : {}),
      ...(topic ? { topic } : {}),
      ...((p.is_private ?? p.isPrivate) ? { isPrivate: true } : {}),
    };
  });
}
