import "server-only";
import { unstable_cache } from "next/cache";
import { DEFAULT_CONTENT, type PageContent } from "@/data/siteContent";
import { CONTENT_SCHEMA, mergeContent, PUBLISH_PAGES, type AdminContent, type PublishPage } from "./pageContent";
import { getAdminSupabase } from "./supabase/admin";
import { serviceRoleConfigured } from "./supabase/env";

/** 게시하면 이 태그로 고객 화면 캐시를 비운다 */
export const CONTENT_TAG = "site-content";

/** 게시된 원본 (구조 버전이 다르면 없는 것으로) — 게시할 때까지 캐시 */
const readPublished = unstable_cache(
  async (page: PublishPage): Promise<unknown> => {
    if (!serviceRoleConfigured()) return null;
    const { data } = await getAdminSupabase().from("page_contents").select("data, schema").eq("page", page).maybeSingle();
    return data && data.schema === CONTENT_SCHEMA ? data.data : null;
  },
  ["page-content"],
  { tags: [CONTENT_TAG] },
);

/** 고객 화면용 — 게시본을 기본값 위에 얹은 값 (게시본이 없거나 DB 오류면 기본값) */
export async function getPublishedContent<T extends PageContent>(page: PublishPage): Promise<T> {
  const def = DEFAULT_CONTENT[page] as T;
  try {
    return mergeContent(def, await readPublished(page));
  } catch {
    return def;
  }
}

/** 관리자 디자인 모드 — 페이지별 게시본 + 버전 기록 (최근 30개) */
export async function getAdminContent(): Promise<AdminContent> {
  const out = Object.fromEntries(PUBLISH_PAGES.map((p) => [p, { published: null, version: null, versions: [] }])) as unknown as AdminContent;
  if (!serviceRoleConfigured()) return out;
  const db = getAdminSupabase();
  const [{ data: rows }, { data: vers }] = await Promise.all([
    db.from("page_contents").select("page, data, schema, version"),
    db.from("page_content_versions").select("page, version, data, schema, note, created_at, created_by").eq("schema", CONTENT_SCHEMA).order("version", { ascending: false }).limit(30 * PUBLISH_PAGES.length),
  ]);
  for (const r of rows ?? []) {
    if (r.schema !== CONTENT_SCHEMA || !(r.page in out)) continue;
    out[r.page as PublishPage].published = r.data as PageContent;
    out[r.page as PublishPage].version = r.version;
  }
  for (const v of vers ?? []) {
    const slot = out[v.page as PublishPage];
    if (!slot || slot.versions.length >= 30) continue;
    slot.versions.push({ version: v.version, note: v.note ?? "", at: v.created_at, by: v.created_by, data: v.data as PageContent });
  }
  return out;
}

/** 게시 — 버전 한 줄 쌓고 게시본을 바꾼다. 새 버전 번호를 돌려준다 */
export async function publishContent(page: PublishPage, data: PageContent, note: string, by: string | null): Promise<{ version: number; at: string }> {
  const db = getAdminSupabase();
  const { data: last } = await db.from("page_content_versions").select("version").eq("page", page).order("version", { ascending: false }).limit(1).maybeSingle();
  const version = (last?.version ?? 0) + 1;
  const at = new Date().toISOString();
  const { error: vErr } = await db.from("page_content_versions").insert({ page, version, data, schema: CONTENT_SCHEMA, note: note || null, created_at: at, created_by: by });
  if (vErr) throw new Error(vErr.code === "23505" ? "다른 곳에서 방금 게시했어요. 새로고침한 뒤 다시 게시해 주세요." : vErr.message);
  const { error } = await db.from("page_contents").upsert({ page, data, schema: CONTENT_SCHEMA, version, published_at: at, published_by: by });
  if (error) throw new Error(error.message);
  return { version, at };
}
