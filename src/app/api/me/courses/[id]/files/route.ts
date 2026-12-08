import { NextResponse, type NextRequest } from "next/server";
import { getProfile, getUser } from "@/lib/auth";
import { FILE_BUCKET } from "@/lib/courseFiles";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getMyCourse } from "@/lib/vod";

/**
 * GET /api/me/courses/:id/files?p=<path> — 강의 자료 내려받기.
 * 수강권한·기한을 확인하고, 열린 영상의 자료이거나 그 강의 PART 자료일 때만 1분짜리 주소로 보낸다.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/me/courses/[id]/files">) {
  const user = await getUser();
  const profile = user ? await getProfile(user.id) : null;
  if (!profile) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 });
  const classId = Number((await params).id);
  const path = request.nextUrl.searchParams.get("p") ?? "";

  const access = await getMyCourse(profile.id, classId);
  if (!access.ok) return NextResponse.json({ error: "수강 권한이 없어요" }, { status: 403 });
  const { videos, parts } = access.course;
  // 잠긴 영상은 files 가 비어서 내려온다 (vod.withLocks)
  const file = [...videos.flatMap((v) => v.files), ...parts.flatMap((p) => p.files)].find((f) => f.path === path);
  if (!file) return NextResponse.json({ error: "자료를 찾을 수 없어요" }, { status: 404 });

  const { data, error } = await getAdminSupabase().storage.from(FILE_BUCKET).createSignedUrl(file.path, 60, { download: file.name });
  if (error || !data) return NextResponse.json({ error: "자료를 열지 못했어요" }, { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
