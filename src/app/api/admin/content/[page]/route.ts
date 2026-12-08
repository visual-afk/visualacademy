import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import type { PageContent } from "@/data/siteContent";
import { bad, guardAdmin } from "@/lib/adminApi";
import { getAdmin } from "@/lib/auth";
import { isPublishPage, validateContent } from "@/lib/pageContent";
import { CONTENT_TAG, publishContent } from "@/lib/pageContentServer";

/**
 * PUT /api/admin/content/:page { data, note } — 디자인 모드 게시.
 * 버전을 하나 쌓고 게시본을 바꾼 뒤 고객 화면 캐시를 바로 비운다 (다음 방문부터 새 내용).
 */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/admin/content/[page]">) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const { page } = await ctx.params;
  if (!isPublishPage(page)) return bad("게시할 수 없는 페이지예요", 404);
  const b = (await request.json().catch(() => null)) as { data?: unknown; note?: unknown } | null;
  if (!b) return bad("요청 형식이 올바르지 않아요");
  const err = validateContent(b.data);
  if (err) return bad(err);
  const note = String(b.note ?? "").trim().slice(0, 80);
  try {
    const r = await publishContent(page, b.data as PageContent, note, (await getAdmin())?.name ?? null);
    revalidateTag(CONTENT_TAG, { expire: 0 });
    return NextResponse.json(r);
  } catch (e) {
    return bad(`게시하지 못했어요: ${(e as Error).message}`, 500);
  }
}
