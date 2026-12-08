/*
 * 아임웹 시절 주소 → 새 사이트 주소.
 * - trifield.co.kr(옛 아임웹 대표 도메인)로 들어오면 visualacademy.co.kr 로 보낸다 (인스타·블로그에 걸린 링크)
 * - 아임웹 상품 주소(/online/?idx=220, /shop_view/?idx=155 …)는 같은 강의의 새 상세페이지로 보낸다
 */
export const CANONICAL_ORIGIN = "https://visualacademy.co.kr";
const OLD_HOSTS = new Set(["trifield.co.kr", "www.trifield.co.kr"]);

/* 아임웹 상품번호 → 우리 클래스 slug. 'imweb-숫자' slug 는 자동으로 맞춘다 */
const IDX_TO_SLUG: Record<number, string> = {
  208: "owner-auto", 203: "2000-plan", 193: "trifield-seminar", 51: "hair-science-analyst", 3: "softening-perm",
  155: "level-1", 161: "level-2", 214: "level-3", 163: "level-4", 220: "hair-science-basic",
};
const IMWEB_SLUG_IDX = new Set([199, 196, 194, 191, 190, 187, 185, 184, 178, 171, 170, 168, 140, 139, 129, 126, 124, 112, 111, 106, 103, 92, 82, 57, 14, 5, 4]);

/* 새 사이트에 실제로 있는 경로 — trifield 로 들어와도 그대로 옮겨 준다 */
const SITE_PREFIXES = ["/about", "/classes", "/guide", "/login", "/signup", "/mypage", "/checkout", "/privacy", "/terms", "/auth"];

function classPathForIdx(idx: number): string {
  const slug = IDX_TO_SLUG[idx] ?? (IMWEB_SLUG_IDX.has(idx) ? `imweb-${idx}` : null);
  return slug ? `/classes/${slug}` : "/classes";
}

/** 옮겨야 하면 새 주소(절대 URL)를, 아니면 null */
export function imwebRedirectTarget(host: string | null, origin: string, pathname: string, search: URLSearchParams): string | null {
  const h = (host ?? "").toLowerCase().split(":")[0];
  const fromOldHost = OLD_HOSTS.has(h);
  const idx = search.get("idx");
  // 아임웹 상품 주소: 한 단계 경로(/online/, /shop_view/ …) + 숫자 idx. 새 사이트는 idx 를 쓰지 않는다
  const isImwebProduct = !!idx && /^\d+$/.test(idx) && /^\/[^/]+\/?$/.test(pathname) && !pathname.startsWith("/api");

  if (isImwebProduct) return (fromOldHost ? CANONICAL_ORIGIN : origin) + classPathForIdx(Number(idx));
  if (!fromOldHost) return null;
  const keep = pathname === "/" || SITE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  return CANONICAL_ORIGIN + (keep ? pathname + (search.toString() ? `?${search}` : "") : "/");
}
