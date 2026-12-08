import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { popupColumns, popupForm, validatePopup, type PopupForm, type PopupRow } from "@/lib/popups";
import { listPopups } from "@/lib/popupsServer";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** GET /api/admin/popups — 목록 (최근 등록 순) */
export async function GET() {
  const denied = await guardAdmin();
  if (denied) return denied;
  try {
    return NextResponse.json({ popups: (await listPopups()).map(popupForm) });
  } catch (e) {
    return bad(`목록을 불러오지 못했어요: ${(e as Error).message}`, 500);
  }
}

/** POST /api/admin/popups — 등록 (복제도 이걸로: 화면이 꺼진 상태·"(복사본)" 제목으로 보낸다) */
export async function POST(request: NextRequest) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const p = (await request.json().catch(() => null)) as PopupForm | null;
  if (!p) return bad("요청 형식이 올바르지 않아요");
  const err = validatePopup(p);
  if (err) return bad(err);
  const { data, error } = await getAdminSupabase().from("popups").insert(popupColumns(p)).select("*").single();
  if (error) return bad(`저장하지 못했어요: ${error.message}`, 500);
  return NextResponse.json({ popup: popupForm(data as PopupRow) });
}
