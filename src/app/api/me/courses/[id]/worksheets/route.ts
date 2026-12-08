import { NextResponse, type NextRequest } from "next/server";
import { getProfile, getUser } from "@/lib/auth";
import { getMyCourse, refreshWorksheets } from "@/lib/vod";

/**
 * POST /api/me/courses/:classId/worksheets
 * 워크시트 위젯에서 제출했을 때(또는 채점을 기다리는 동안) 2000플랜 DB 를 다시 확인해 잠금·진도·채점 상태를 돌려준다.
 */
export async function POST(request: NextRequest, { params }: RouteContext<"/api/me/courses/[id]/worksheets">) {
  const user = await getUser();
  const profile = user ? await getProfile(user.id) : null;
  if (!profile) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 });
  const access = await getMyCourse(profile.id, Number((await params).id));
  if (!access.ok) return NextResponse.json({ error: access.reason === "expired" ? "수강 기간이 끝났어요" : "수강 권한이 없어요" }, { status: 403 });
  return NextResponse.json(await refreshWorksheets(access.course, profile, request.nextUrl.origin));
}
