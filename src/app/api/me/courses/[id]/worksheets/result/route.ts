import { NextResponse, type NextRequest } from "next/server";
import { getProfile, getUser } from "@/lib/auth";
import { getWsResult, twokplanConfigured, worksheetIdentity } from "@/lib/twokplan";
import { getClassVideos, getMyCourse } from "@/lib/vod";

/**
 * GET /api/me/courses/:classId/worksheets/result?video=<강의 id>
 * 그 강의 워크시트의 가장 최근 AI 첨삭 결과 — 채점 서버가 만든 결과 HTML 을 그대로, 강의 화면 iframe 에 띄운다.
 * 스크립트는 막고(CSP sandbox, allow-scripts 없음) 링크는 새 탭으로 연다.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/me/courses/[id]/worksheets/result">) {
  const user = await getUser();
  const profile = user ? await getProfile(user.id) : null;
  if (!profile) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 });
  const classId = Number((await params).id);
  const access = await getMyCourse(profile.id, classId);
  if (!access.ok) return NextResponse.json({ error: "수강 권한이 없어요" }, { status: 403 });
  const video = (await getClassVideos(classId)).find((v) => v.id === request.nextUrl.searchParams.get("video"));
  if (!video?.ws || !twokplanConfigured()) return NextResponse.json({ error: "워크시트가 없는 강의예요" }, { status: 404 });

  const result = await getWsResult(worksheetIdentity(profile), video.ws);
  if (!result) return NextResponse.json({ error: "아직 채점 결과가 없어요" }, { status: 404 });
  const base = '<base target="_blank">';
  const html = /<head[^>]*>/i.test(result.html) ? result.html.replace(/<head[^>]*>/i, (m) => m + base) : base + result.html;
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src * data:; style-src 'unsafe-inline' *; font-src * data:",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
