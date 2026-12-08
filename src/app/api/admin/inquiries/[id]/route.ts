import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { getAdmin } from "@/lib/auth";
import { getAdminSupabase } from "@/lib/supabase/admin";

const STATUSES = ["new", "prog", "done"];

/**
 * PATCH /api/admin/inquiries/:id { status?, memo?, reply? } — 처리 상태 · 담당자 메모 · 강의 문의 답변.
 * 답변을 저장하면 replied_at 을 찍고 상태를 '완료'로 바꾼다 (빈 답변이면 답변 삭제).
 */
export async function PATCH(request: NextRequest, { params }: RouteContext<"/api/admin/inquiries/[id]">) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const id = (await params).id;
  const b = (await request.json().catch(() => null)) as { status?: unknown; memo?: unknown; reply?: unknown } | null;
  if (!b) return bad("요청 형식이 올바르지 않아요");
  const admin = await getAdmin();
  const now = new Date().toISOString();
  const change: Record<string, unknown> = {};
  if (b.status !== undefined) {
    if (!STATUSES.includes(String(b.status))) return bad("처리 상태가 올바르지 않아요");
    Object.assign(change, { status: b.status, handled: b.status === "done", status_changed_at: now, handled_by: admin?.name ?? null });
  }
  if (b.memo !== undefined) change.memo = String(b.memo).slice(0, 2000);
  if (b.reply !== undefined) {
    const reply = String(b.reply).trim().slice(0, 2000);
    Object.assign(change, reply
      ? { reply, replied_at: now, status: "done", handled: true, status_changed_at: now, handled_by: admin?.name ?? null }
      : { reply: null, replied_at: null });
  }
  if (!Object.keys(change).length) return bad("바꿀 내용이 없어요");
  const { data, error } = await getAdminSupabase().from("inquiries").update(change).eq("id", id).select("id, status, memo, reply, replied_at").maybeSingle();
  if (error) return bad(`저장하지 못했어요: ${error.message}`, 500);
  if (!data) return bad("문의를 찾을 수 없어요", 404);
  return NextResponse.json({ inquiry: data });
}
