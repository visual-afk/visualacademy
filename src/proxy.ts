import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, adminGateEnabled, verifyAdminSession } from "@/lib/adminSession";
import { imwebRedirectTarget } from "@/lib/imwebRedirect";

/*
 * 요청마다 ① Supabase 로그인 세션 갱신 ② 로그인이 필요한 화면 막기.
 * - /mypage: 카카오 로그인 고객
 * - /checkout 은 막지 않는다 (12.07): 신청 정보 입력까지는 로그인 없이, 결제 수단을 열 때 로그인을 확인한다.
 *   주문 생성(/api/orders)과 결제 완료 화면(/checkout/success)은 각자 로그인을 확인한다.
 * - /admin/*, /api/admin/*: 관리자 서명 쿠키 (visual-auto 본사 계정 또는 허용된 카카오 계정)
 * Supabase 키가 아직 없으면(목업 단계) 고객 화면은 막지 않는다.
 */
const CUSTOMER_PATHS = ["/mypage"];
const matches = (path: string, base: string) => path === base || path.startsWith(base + "/");

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // 옛 아임웹 주소(trifield.co.kr, /online/?idx=…)는 새 페이지로 영구 이동
  const moved = imwebRedirectTarget(request.headers.get("host"), request.nextUrl.origin, path, request.nextUrl.searchParams);
  if (moved) return NextResponse.redirect(moved, 308);

  if ((matches(path, "/admin") && !matches(path, "/admin/login")) || matches(path, "/api/admin")) {
    if (adminGateEnabled() && !(await verifyAdminSession(request.cookies.get(ADMIN_COOKIE)?.value))) {
      if (path.startsWith("/api/")) return NextResponse.json({ error: "관리자 로그인이 필요해요" }, { status: 401 });
      const url = request.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && CUSTOMER_PATHS.some((p) => matches(path, p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // 정적 파일·이미지는 건너뛴다
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
