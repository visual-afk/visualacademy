/*
 * 아임웹 강의 상품의 구매평을 클래스 상세(class_contents.detail.reviews)로 옮긴다. 여러 번 돌려도 안전(덮어씀).
 * - 구매평 목록은 아임웹 상품 페이지가 부르는 /shop/prod_review_pc_html.cm 을 페이지 끝까지 넘겨 모은다
 * - 강의 상품만 옮긴다 (샴푸·펌제 같은 제품 구매평은 대상 아님) — 짝은 IDX_TO_SLUG
 * - 사진은 우리 Storage(class-images/imweb/reviews/)로 복사해 주소를 바꾼다 (아임웹을 닫아도 남게)
 * - 실명(한글 2~4자)은 '김○○' 처럼 가린다. 닉네임·아이디(아임웹이 이미 가린 것)는 그대로
 * 실행: npx tsx --env-file=.env.local scripts/import-imweb-reviews.ts          ← 미리보기 (DB 안 바꿈)
 *       npx tsx --env-file=.env.local scripts/import-imweb-reviews.ts --apply  ← 반영
 */
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { Review } from "@/lib/types";
import { IMAGE_BUCKET } from "@/lib/uploads";

/* 기존 아임웹 사이트의 아임웹 기본 주소 — 도메인(visualacademy.co.kr·trifield.co.kr)은 새 사이트로 옮겨 가므로 이 주소를 쓴다 */
const SITE = "https://ygyg042225861.imweb.me";
const APPLY = process.argv.includes("--apply");

/* 구매평이 있는 아임웹 강의 상품번호 → 우리 클래스 slug (2026-12-07 기준 전체 상품 1~300 조사) */
const IDX_TO_SLUG: Record<number, string> = {
  3: "softening-perm", // 손상모 연화 펌 교육
  4: "imweb-4", // 헤어디자이너 기초 모발과학 교육
  51: "hair-science-analyst", // 4주 과정 모발 과학 분석사 교육
  106: "imweb-106", // 구름펌 디자인&시술 펌 교육
  193: "trifield-seminar", // 트리필드 세미나 : 다중환원
};

type Scraped = { code: string; rating: number; name: string; date: string; text: string; images: string[] };

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");

function toText(html: string): string {
  const s = decode(html.replace(/<div class="dummy _dummy">[\s\S]*?<\/div>/, "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""));
  // 아임웹은 줄마다 빈 줄을 하나씩 끼워 넣는다 — 연속 빈 줄은 하나로
  return s.split("\n").map((l) => l.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function parse(html: string): Scraped[] {
  return html.split('<li class="list_review_inner').slice(1).map((li) => {
    const head = li.split("_review_body")[0];
    const meta = li.match(/use_summary[^>]*>\s*<div>([\s\S]*?)<\/div>\s*(?:<div>([\s\S]*?)<\/div>)?/);
    const body = li.match(/_review_body[^>]*>([\s\S]*?)<\/span>\s*(?:<span class="_block_review_command|<\/div>)/);
    const imgs = [...li.matchAll(/(https?:\/\/cdn(?:-optimized)?\.imweb\.me\/upload\/[^"')\s?]+)/g)].map((m) =>
      m[1].replace("cdn-optimized.imweb.me", "cdn.imweb.me"),
    );
    return {
      code: li.match(/_comment_(c[0-9a-f]+)/)![1],
      rating: (head.match(/bt-star active/g) ?? []).length,
      name: meta ? toText(meta[1]) : "",
      date: meta?.[2]?.trim().slice(0, 10) ?? "",
      text: body ? toText(body[1]) : "",
      images: [...new Set(imgs)],
    };
  });
}

async function fetchReviews(idx: number): Promise<Scraped[]> {
  const seen = new Map<string, Scraped>();
  for (let page = 1; page <= 100; page++) {
    const res = await fetch(`${SITE}/shop/prod_review_pc_html.cm`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ prod_idx: String(idx), review_page: String(page), qna_page: "1", only_photo: "N", rating: "0" }),
    });
    if (!res.ok) throw new Error(`아임웹 상품 ${idx} 구매평 ${page}쪽: ${res.status}`);
    const fresh = parse(await res.text()).filter((r) => !seen.has(r.code));
    if (!fresh.length) break; // 마지막 쪽을 넘기면 같은 목록이 되풀이된다
    for (const r of fresh) seen.set(r.code, r);
  }
  return [...seen.values()];
}

/** 한글 실명(2~4자)만 가린다: 김은화 → 김○○ */
const maskName = (n: string) => (/^[가-힣]{2,4}$/.test(n) ? n[0] + "○".repeat(n.length - 1) : n);

async function main() {
  const db = getAdminSupabase();
  const { data: classes, error } = await db.from("classes").select("id, slug, name").in("slug", Object.values(IDX_TO_SLUG));
  if (error) throw error;

  const copied = new Map<string, string>();
  const copyImage = async (src: string): Promise<string | null> => {
    const file = src.split("/").slice(-2).join("-"); // 폴더명-파일명 (아임웹은 폴더마다 이름이 겹칠 수 있음)
    if (copied.has(file)) return copied.get(file)!;
    if (!APPLY) return src;
    const res = await fetch(src);
    if (!res.ok) return null;
    const path = `imweb/reviews/${file}`;
    const { error: upErr } = await db.storage
      .from(IMAGE_BUCKET)
      .upload(path, Buffer.from(await res.arrayBuffer()), { contentType: res.headers.get("content-type") ?? "image/jpeg", upsert: true });
    if (upErr) throw new Error(`이미지 올리기 실패 ${path}: ${upErr.message}`);
    const url = db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    copied.set(file, url);
    return url;
  };

  let total = 0;
  for (const [idx, slug] of Object.entries(IDX_TO_SLUG)) {
    const c = classes?.find((x) => x.slug === slug);
    if (!c) {
      console.log(`- 아임웹 ${idx}: 우리 클래스 '${slug}' 없음 — 건너뜀`);
      continue;
    }
    const scraped = (await fetchReviews(Number(idx))).filter((r) => r.text);
    const reviews: Review[] = [];
    for (const r of scraped) {
      const images: string[] = [];
      for (const s of r.images) {
        const u = await copyImage(s);
        if (u) images.push(u);
      }
      reviews.push({
        name: maskName(r.name),
        text: r.text,
        rating: r.rating || 5,
        ...(r.date ? { date: r.date } : {}),
        ...(images.length ? { images } : {}),
      });
    }
    total += reviews.length;
    const photos = reviews.reduce((n, r) => n + (r.images?.length ?? 0), 0);
    console.log(`${APPLY ? "✓" : "·"} #${c.id} ${c.name} ← 아임웹 ${idx}: 구매평 ${reviews.length}개 (사진 ${photos}장)`);
    for (const r of reviews.slice(0, 2)) console.log(`    ${r.date ?? ""} ${r.name} ★${r.rating} ${r.text.replace(/\s+/g, " ").slice(0, 60)}`);
    if (!APPLY) continue;

    const { data: cc } = await db.from("class_contents").select("detail").eq("class_id", c.id).maybeSingle();
    const detail = { ...((cc?.detail as Record<string, unknown> | null) ?? {}), reviews };
    const { error: upErr } = await db
      .from("class_contents")
      .upsert({ class_id: c.id, detail, updated_at: new Date().toISOString() }, { onConflict: "class_id" });
    if (upErr) throw new Error(`${c.name}: ${upErr.message}`);
  }
  console.log(APPLY ? `구매평 ${total}개 옮김` : `구매평 ${total}개 — 미리보기만 했어요. 반영하려면 --apply`);
}

main().catch((e) => {
  console.error("가져오기 실패:", e.message ?? e);
  process.exit(1);
});
