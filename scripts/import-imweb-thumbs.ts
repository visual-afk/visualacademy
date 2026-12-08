/*
 * 썸네일이 비어 있는 아임웹 클래스(slug imweb-상품번호, 또는 import-imweb-classes 의 slug)에 아임웹 대표이미지를 넣는다.
 * import-imweb-soldout.ts 는 썸네일을 넣지 않아서(11.18 품절 카드 시안), 나중에 판매를 다시 연 강의(구름펌·기초 모발 과학 등)가 '사진 없음'으로 보인다.
 * - 이미지 출처: 아임웹 상품 페이지의 지금 대표이미지(og:image) → 안 열리면(숨김) 상품 전체 엑셀의 대표이미지URL
 *   (엑셀은 node scripts/imweb-excel-to-json.mjs "<상품_전체.xlsx>" 로 .local-preview/imweb-export.json 을 먼저 만든다)
 * - 우리 Storage(class-images/imweb/)로 복사해서 주소를 바꾼다 (아임웹을 닫아도 남게)
 * - 이미 썸네일이 있는 클래스는 건드리지 않는다. --force 를 주면 덮어쓴다. --dry 는 바꿀 목록만 보여준다.
 * 실행: npx tsx --env-file=.env.local scripts/import-imweb-thumbs.ts [--dry] [--force]
 */
import { existsSync, readFileSync } from "node:fs";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { IMAGE_BUCKET } from "@/lib/uploads";

/* 아임웹 원래 주소 — www.visualacademy.co.kr 은 12.08부터 새 사이트라 아임웹 상품 페이지가 없다 */
const SITE = "https://ygyg042225861.imweb.me";
const DRY = process.argv.includes("--dry");
const FORCE = process.argv.includes("--force");

/* import-imweb-classes.ts 의 slug → 아임웹 상품번호 (그 외는 imweb-숫자) */
const SLUG_TO_IDX: Record<string, number> = {
  "owner-auto": 208, "2000-plan": 203, "trifield-seminar": 193, "hair-science-analyst": 51, "softening-perm": 3,
  "level-1": 155, "level-2": 161, "level-3": 214, "level-4": 163,
};

const EXPORT = ".local-preview/imweb-export.json";
const excel: Record<string, { thumb?: string }> = existsSync(EXPORT) ? JSON.parse(readFileSync(EXPORT, "utf8")) : {};

async function pageThumb(idx: number): Promise<string | null> {
  const res = await fetch(`${SITE}/shop_view/?idx=${idx}`);
  if (!res.ok) return null;
  const html = await res.text();
  if (!/<template id="prodDetailPC">/.test(html)) return null; // 숨김 상품은 대표 페이지로 돌아간다
  const og = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/)?.[1];
  return og && /^https:\/\//.test(og) ? og.replace(/\?.*$/, "") : null;
}

async function main() {
  const db = getAdminSupabase();
  const { data: classes, error } = await db.from("classes").select("id, slug, name, class_contents(thumbnail_url)");
  if (error) throw error;
  type Row = { id: number; slug: string; name: string; class_contents: { thumbnail_url: string | null } | { thumbnail_url: string | null }[] | null };
  const one = (v: Row["class_contents"]) => (Array.isArray(v) ? v[0] : v);

  let done = 0;
  for (const c of (classes ?? []) as Row[]) {
    const idx = SLUG_TO_IDX[c.slug] ?? Number(c.slug.match(/^imweb-(\d+)$/)?.[1] ?? NaN);
    if (!Number.isFinite(idx)) continue;
    if (one(c.class_contents)?.thumbnail_url && !FORCE) continue;

    const src = (await pageThumb(idx)) ?? excel[String(idx)]?.thumb ?? null;
    if (!src) {
      console.log(`- #${c.id} ${c.name}: 아임웹 대표이미지를 찾지 못했어요 (엑셀 JSON 이 있는지 확인)`);
      continue;
    }
    if (DRY) {
      console.log(`· #${c.id} ${c.name} ← ${src}`);
      continue;
    }
    const res = await fetch(src);
    if (!res.ok) {
      console.log(`- #${c.id} ${c.name}: 이미지 받기 실패 ${res.status}`);
      continue;
    }
    const file = src.split("/").pop() || `${idx}.png`;
    const path = `imweb/${file}`;
    const { error: upErr } = await db.storage
      .from(IMAGE_BUCKET)
      .upload(path, Buffer.from(await res.arrayBuffer()), { contentType: res.headers.get("content-type")?.split(";")[0] ?? "image/png", upsert: true });
    if (upErr) throw new Error(`이미지 올리기 실패 ${path}: ${upErr.message}`);
    const url = db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    const { error: ccErr } = await db
      .from("class_contents")
      .upsert({ class_id: c.id, thumbnail_url: url, updated_at: new Date().toISOString() }, { onConflict: "class_id" });
    if (ccErr) throw new Error(`${c.name}: ${ccErr.message}`);
    done++;
    console.log(`✓ #${c.id} ${c.name} ← 아임웹 ${idx}`);
  }
  console.log(DRY ? "(--dry: 바꾸지 않았어요)" : `썸네일 ${done}개 넣음`);
}

main().catch((e) => {
  console.error("실패:", e.message ?? e);
  process.exit(1);
});
