import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { getAdmin } from "@/lib/auth";
import { dayDiff, kstToday } from "@/lib/opsStatus";
import { applyTossPayment, syncFromToss, type OrderRow } from "@/lib/orders";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { cancelPayment, TossError } from "@/lib/toss";

/*
 * POST /api/admin/orders/:id { action, ... } — 수강 관리 · 환불·취소 처리 화면의 담당자 동작
 *   check     { key: "sheet_done" | "notice_sent", on }  담당자 체크 (입금시트 · 안내 발송)
 *   complete                                            수강확정 → 수강완료 (오프라인은 강의 당일부터)
 *   deposit   { op: "check" | "cancel" }                가상계좌 입금 확인(토스에 다시 물어 반영) · 입금 전 취소
 *   edit      { applicant?, option?, reason }           신청자 정보·옵션 수정 (사유 필수, 이력 남김)
 *   settle    { exclude }                               정산에서 빼기 / 다시 넣기
 *   reject    { reason }                                취소 요청 반려 → 수강확정으로 되돌림 (마이페이지에 사유 표시)
 */
type Body = {
  action?: string; key?: string; on?: boolean; op?: string; reason?: string; exclude?: boolean; option?: string | null;
  applicant?: { name?: string; phone?: string; email?: string; shop?: string };
};
type Full = OrderRow & {
  option_label: string | null; ops: Record<string, { at: string; by: string }> | null; edits: unknown[] | null;
  cancel_request: Record<string, unknown> | null; exclude_from_settle: boolean;
  classes: { type: string; date: string | null } | null;
};

const CHECKS = ["sheet_done", "notice_sent"];

export async function POST(request: NextRequest, { params }: RouteContext<"/api/admin/orders/[id]">) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const id = (await params).id;
  const b = (await request.json().catch(() => null)) as Body | null;
  if (!b?.action) return bad("요청 형식이 올바르지 않아요");
  const db = getAdminSupabase();
  const { data } = await db.from("orders").select("*, classes(type, date)").eq("id", id).maybeSingle();
  const o = data as Full | null;
  if (!o) return bad("주문을 찾을 수 없어요", 404);
  const by = (await getAdmin())?.name ?? "관리자";
  const now = new Date().toISOString();
  const save = async (change: Record<string, unknown>) => {
    const { error } = await db.from("orders").update({ ...change, updated_at: now }).eq("id", id);
    if (error) throw new Error(error.message);
  };

  try {
    switch (b.action) {
      case "check": {
        if (!CHECKS.includes(b.key ?? "")) return bad("체크 항목이 올바르지 않아요");
        const ops = { ...(o.ops ?? {}) };
        if (b.on) ops[b.key!] = { at: now, by };
        else delete ops[b.key!];
        await save({ ops });
        return NextResponse.json({ ops });
      }
      case "complete": {
        if (o.status !== "수강확정") return bad("수강확정인 건만 수강완료로 바꿀 수 있어요");
        const online = o.classes?.type === "online";
        if (!online && (!o.classes?.date || dayDiff(o.classes.date, kstToday()) > 0)) return bad("수강완료는 강의 당일부터 누를 수 있어요");
        await save({ status: "수강완료" });
        return NextResponse.json({ status: "수강완료" });
      }
      case "deposit": {
        if (o.status !== "입금대기") return bad("입금 대기인 건이 아니에요");
        if (b.op === "check") {
          await syncFromToss(o.order_no);
          const { data: after } = await db.from("orders").select("status").eq("id", id).single();
          return NextResponse.json({ status: after?.status, deposited: after?.status !== "입금대기" });
        }
        if (b.op === "cancel") {
          const { data: pay } = await db.from("payments").select("toss_payment_key, amount, tax_type").eq("order_id", id).maybeSingle();
          if (pay?.toss_payment_key) {
            const p = await cancelPayment(pay.toss_payment_key, "관리자 취소 (입금 전)", undefined, `admin-cancel-${id}`, pay.tax_type === "exempt" ? pay.amount : 0);
            await applyTossPayment(o, p);
          } else {
            await save({ status: "신청취소" });
          }
          return NextResponse.json({ status: "신청취소" });
        }
        return bad("요청 형식이 올바르지 않아요");
      }
      case "edit": {
        const reason = (b.reason ?? "").trim();
        if (!reason) return bad("수정 사유를 적어 주세요");
        const prev = { applicant: o.applicant, option: o.option_label };
        const a = b.applicant ?? {};
        const applicant = {
          ...o.applicant,
          ...(a.name !== undefined ? { name: String(a.name).trim().slice(0, 40) } : {}),
          ...(a.phone !== undefined ? { phone: String(a.phone).replace(/[^0-9]/g, "").slice(0, 11) } : {}),
          ...(a.email !== undefined ? { email: String(a.email).trim().slice(0, 120) } : {}),
          ...(a.shop !== undefined ? { shop: String(a.shop).trim().slice(0, 80) } : {}),
        };
        if (!applicant.name) return bad("이름을 입력해 주세요");
        if (!/^01\d{8,9}$/.test(applicant.phone ?? "")) return bad("휴대폰 번호를 확인해 주세요");
        const option = b.option === undefined ? o.option_label : (b.option ?? "").trim().slice(0, 80) || null;
        const edits = [...(o.edits ?? []), { at: now, by, reason: reason.slice(0, 200), before: prev, after: { applicant, option } }];
        await save({ applicant, option_label: option, edits });
        return NextResponse.json({ applicant, option });
      }
      case "settle": {
        await save({ exclude_from_settle: !!b.exclude });
        return NextResponse.json({ exclude: !!b.exclude });
      }
      case "reject": {
        const reason = (b.reason ?? "").trim();
        if (!reason) return bad("반려 사유를 적어 주세요 (고객 마이페이지에 보여요)");
        if (o.status !== "취소신청") return bad("취소 요청 중인 건만 반려할 수 있어요");
        const cancel_request = { ...(o.cancel_request ?? {}), state: "rejected", rejectReason: reason.slice(0, 200), handledAt: now, handledBy: by };
        await save({ status: "수강확정", cancel_request });
        return NextResponse.json({ status: "수강확정", cancel_request });
      }
      default:
        return bad("알 수 없는 동작이에요");
    }
  } catch (e) {
    return bad(e instanceof TossError ? `토스 처리 실패: ${e.message}` : `처리하지 못했어요: ${(e as Error).message}`, 502);
  }
}
