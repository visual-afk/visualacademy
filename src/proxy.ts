import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PREPARING_MSG, SITE_PREPARING } from "@/data/site";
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
/* 자사몰 준비중(SITE_PREPARING, src/data/site.ts) — 이 주소들은 주소는 그대로 두고 준비중 안내 화면(/preparing)을 보여준다 */
const PREPARING_PATHS = ["/login", "/signup", "/mypage"];
/* 자사몰 준비중 — 고객 결제·회원 API 도 막는다 (화면을 거치지 않은 요청 대비) */
const PREPARING_APIS = ["/api/orders", "/api/me"];

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // 옛 아임웹 주소(trifield.co.kr, /online/?idx=…)는 새 페이지로 영구 이동
  const moved = imwebRedirectTarget(request.headers.get("host"), request.nextUrl.origin, path, request.nextUrl.searchParams);
  if (moved) return NextResponse.redirect(moved, 308);

  // 자사몰 준비중 — 고객 로그인·가입·마이페이지·결제 막기. 관리자(/admin, /api/admin, 관리자 카카오 로그인 콜백)는 건드리지 않는다
  if (SITE_PREPARING) {
    if (PREPARING_PATHS.some((p) => matches(path, p))) {
      const url = request.nextUrl.clone();
      url.pathname = "/preparing";
      url.search = "";
      return NextResponse.rewrite(url);
    }
    if (PREPARING_APIS.some((p) => matches(path, p))) {
      return NextResponse.json({ error: `${PREPARING_MSG.title} ${PREPARING_MSG.desc}` }, { status: 503 });
    }
    // 카카오 로그인 콜백: 관리자 화면에서 시작한 로그인(next=/admin…)만 통과
    if (path === "/auth/callback" && !(request.nextUrl.searchParams.get("next") ?? "").startsWith("/admin")) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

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
