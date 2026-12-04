import { NextResponse } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { listVideoGroups, vimeoConfigured } from "@/lib/vimeo";

/** GET /api/admin/vimeo — 내 Vimeo 영상 전체를 묶음별로 (강의 영상 화면의 "Vimeo에서 불러오기") */
export async function GET() {
  const denied = await guardAdmin();
  if (denied) return denied;
  if (!vimeoConfigured()) return bad("Vimeo 토큰(VIMEO_ACCESS_TOKEN)이 아직 설정되지 않았어요", 503);
  try {
    return NextResponse.json({ groups: await listVideoGroups() });
  } catch (e) {
    return bad(e instanceof Error ? e.message : "Vimeo 에서 불러오지 못했어요", 502);
  }
}
