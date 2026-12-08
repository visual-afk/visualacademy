import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { popupColumns, popupForm, validatePopup, type PopupForm, type PopupRow } from "@/lib/popups";
import { cleanupImages } from "@/lib/popupsServer";
import { getAdminSupabase } from "@/lib/supabase/admin";

type Ctx = RouteContext<"/api/admin/popups/[id]">;

async function load(id: number): Promise<PopupRow | null> {
  const { data } = await getAdminSupabase().from("popups").select("*").eq("id", id).maybeSingle();
  return (data as PopupRow | null) ?? null;
}

/** PUT /api/admin/popups/:id — 수정 (이미지를 바꿨으면 예전 파일 정리) */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const id = Number((await params).id);
  const prev = await load(id);
  if (!prev) return bad("팝업을 찾을 수 없어요", 404);
  const p = (await request.json().catch(() => null)) as PopupForm | null;
  if (!p) return bad("요청 형식이 올바르지 않아요");
  const err = validatePopup(p);
  if (err) return bad(err);
  const { data, error } = await getAdminSupabase().from("popups").update(popupColumns(p)).eq("id", id).select("*").single();
  if (error) return bad(`저장하지 못했어요: ${error.message}`, 500);
  await cleanupImages([prev.image_url, prev.image_mobile_url]);
  return NextResponse.json({ popup: popupForm(data as PopupRow) });
}

/** PATCH /api/admin/popups/:id — 노출 켜기/끄기 { enabled } */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const id = Number((await params).id);
  const b = (await request.json().catch(() => null)) as { enabled?: unknown } | null;
  if (typeof b?.enabled !== "boolean") return bad("요청 형식이 올바르지 않아요");
  const { data, error } = await getAdminSupabase()
    .from("popups")
    .update({ enabled: b.enabled, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) return bad(`저장하지 못했어요: ${error.message}`, 500);
  if (!data) return bad("팝업을 찾을 수 없어요", 404);
  return NextResponse.json({ popup: popupForm(data as PopupRow) });
}

/** DELETE /api/admin/popups/:id — 삭제 (다른 팝업이 안 쓰는 이미지 파일도 정리) */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const id = Number((await params).id);
  const prev = await load(id);
  if (!prev) return bad("팝업을 찾을 수 없어요", 404);
  const { error } = await getAdminSupabase().from("popups").delete().eq("id", id);
  if (error) return bad(`삭제하지 못했어요: ${error.message}`, 500);
  await cleanupImages([prev.image_url, prev.image_mobile_url]);
  return NextResponse.json({ ok: true });
}
