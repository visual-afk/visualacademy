import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { currentPopups } from "@/lib/popupsServer";
import { serviceRoleConfigured } from "@/lib/supabase/env";

/**
 * GET /api/popups/current?path=/classes/abc&device=pc|mobile — 지금 띄울 팝업 (우선순위 순).
 * '로그인한 회원만' 팝업이 있어서 사람마다 답이 다를 수 있어 브라우저에만 60초 캐시한다.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const path = sp.get("path") || "/";
  const device = sp.get("device") === "mobile" ? "mobile" : "pc";
  if (!serviceRoleConfigured() || path.startsWith("/admin")) return NextResponse.json({ popups: [] });
  try {
    const member = !!(await getUser().catch(() => null));
    const popups = await currentPopups(path, device, member);
    return NextResponse.json({ popups }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return NextResponse.json({ popups: [] }); // 팝업 때문에 사이트가 깨지지 않게
  }
}
