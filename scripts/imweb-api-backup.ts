/*
 * 아임웹 숨김·품절 상품의 썸네일과 상세페이지(본문·이미지)를 이 PC 폴더로 모두 내려받는다.
 * 아임웹 공개 페이지는 숨김 상품이 열리지 않아서, 아임웹 Open API(v2)로 읽는다.
 *   - 인증: GET https://api.imweb.me/v2/auth?key=&secret= → access_token (헤더 'access-token')
 *   - 목록: GET https://api.imweb.me/v2/shop/products?prod_status=nosale|soldout&offset=&limit=100
 *   - 상품: GET https://api.imweb.me/v2/shop/products/{상품번호} (목록에 content 가 없을 때)
 *   - 호출 제한: 전체 조회 API 는 초당 1회 → 요청 사이 1.1초 쉰다
 * 키: .env.local 의 IMWEB_API_KEY, IMWEB_API_SECRET (깃에는 안 올라감)
 *
 * 저장 위치(기본): 저장소 바깥 ../imweb-backup/{숨김|품절}/{상품번호}_{이름}/
 *   thumb-1.png … · detail/01.jpg … · content.html(이미지 주소를 내려받은 파일로 바꾼 본문) · product.json · done.json
 * 건너뛰기: 이미 done.json 이 있는 상품, 이미 우리 사이트로 옮긴 상품(import-imweb-*.ts 의 상품번호)
 * 끝나면 ../imweb-backup/report.md 에 숨김/품절별 '새로 가져옴 · 건너뜀 · 실패' 목록을 쓴다.
 *
 * 실행:
 *   npx tsx --env-file=.env.local scripts/imweb-api-backup.ts            (API)
 *   npx tsx scripts/imweb-api-backup.ts --excel .local-preview/imweb-export.json   (키 없이 '상품 전체' 엑셀로, 시험용)
 *   옵션: --out <폴더> · --only 106,3 · --limit 2 · --include-existing (사이트에 있는 상품도 받기)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

type Status = "nosale" | "soldout";
const KO: Record<Status, string> = { nosale: "숨김", soldout: "품절" };
type Product = { no: number; name: string; status: Status; images: string[]; content: string };

const args = process.argv.slice(2);
const opt = (k: string) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : undefined;
};
/* 기본 저장 위치: 구글 드라이브(데스크톱용 Drive)가 있으면 내 드라이브 › 아임웹 강의 보관함 — 저절로 드라이브에 올라간다 */
const DRIVE = "G:/내 드라이브/아임웹 강의 보관함";
const OUT = resolve(opt("--out") ?? (existsSync("G:/내 드라이브") ? DRIVE : join(process.cwd(), "..", "imweb-backup")));
const ONLY = opt("--only")?.split(",").map(Number);
const LIMIT = Number(opt("--limit") ?? Infinity);
const EXCEL = opt("--excel");
const INCLUDE_EXISTING = args.includes("--include-existing");

/* 이미 우리 사이트로 옮긴 아임웹 상품번호 (import-imweb-classes.ts · import-imweb-soldout.ts) */
const ON_SITE = new Set([208, 203, 193, 51, 3, 155, 161, 214, 163, 199, 196, 194, 191, 190, 187, 185, 184, 178, 171, 170, 168, 140, 139, 129, 126, 124, 112, 111, 106, 103, 92, 82, 57, 14, 5, 4]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).replace(/[.,\s]+$/, ""); // 폴더 이름 끝의 마침표·쉼표는 윈도우·구글 드라이브에서 문제를 일으킨다
const abs = (u: string) => (u.startsWith("//") ? `https:${u}` : u);

/* ---------- 상품 목록 읽기 ---------- */
async function fromApi(): Promise<Product[]> {
  const key = process.env.IMWEB_API_KEY, secret = process.env.IMWEB_API_SECRET;
  if (!key || !secret) throw new Error(".env.local 에 IMWEB_API_KEY, IMWEB_API_SECRET 를 넣어 주세요 (아임웹 관리자 → 환경설정 → 외부 서비스 연동(API))");
  const auth = await (await fetch(`https://api.imweb.me/v2/auth?key=${encodeURIComponent(key)}&secret=${encodeURIComponent(secret)}`)).json();
  if (!auth?.access_token) throw new Error(`아임웹 인증 실패: ${JSON.stringify(auth).slice(0, 200)}`);
  const H = { "access-token": auth.access_token as string };
  const get = async (url: string) => {
    await sleep(1100);
    const r = await fetch(url, { headers: H });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || (j.code && j.code !== 200)) throw new Error(`${url} → ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
    return j;
  };
  const out: Product[] = [];
  for (const status of ["nosale", "soldout"] as Status[]) {
    for (let page = 1; ; page++) {
      const j = await get(`https://api.imweb.me/v2/shop/products?prod_status=${status}&offset=${page}&limit=100`);
      const list: Record<string, unknown>[] = j.data?.list ?? [];
      for (const p of list) {
        let content = String(p.content ?? "");
        let images = (p.image_url as string[] | undefined) ?? [];
        if (!content) {
          const d = await get(`https://api.imweb.me/v2/shop/products/${p.no}`);
          const dp = d.data ?? {};
          content = String(dp.content ?? "");
          if (!images.length) images = (dp.image_url as string[] | undefined) ?? [];
        }
        out.push({ no: Number(p.no), name: String(p.name ?? ""), status, images: images.map(abs), content });
      }
      const total = Number(j.data?.pagenation?.total_page ?? j.data?.total_page ?? 1);
      console.log(`${KO[status]} ${page}/${total}쪽 · ${list.length}개`);
      if (page >= total || !list.length) break;
    }
  }
  return out;
}

function fromExcel(file: string): Product[] {
  const x: Record<string, { name: string; status: string; thumb: string; html: string }> = JSON.parse(readFileSync(file, "utf8"));
  return Object.entries(x)
    .filter(([, v]) => v.status === "숨김" || v.status === "품절")
    .map(([no, v]) => ({ no: Number(no), name: v.name, status: v.status === "숨김" ? "nosale" : "soldout", images: v.thumb ? [abs(v.thumb)] : [], content: v.html ?? "" }));
}

/* ---------- 내려받기 ---------- */
async function download(url: string, file: string): Promise<string> {
  const r = await fetch(url.split("?")[0]);
  if (!r.ok) throw new Error(`이미지 ${r.status}: ${url}`);
  const type = r.headers.get("content-type") ?? "";
  const ext = /png/.test(type) ? "png" : /webp/.test(type) ? "webp" : /gif/.test(type) ? "gif" : "jpg";
  const name = `${file}.${ext}`;
  writeFileSync(name, Buffer.from(await r.arrayBuffer()));
  return name;
}

async function save(p: Product, dir: string) {
  mkdirSync(join(dir, "detail"), { recursive: true });
  const thumbs: string[] = [];
  for (const [i, u] of p.images.entries()) thumbs.push(await download(u, join(dir, `thumb-${i + 1}`)));
  /* 본문 이미지: 주소별로 한 번만 받고 content.html 의 주소를 내려받은 파일로 바꾼다 */
  const srcs = [...new Set([...p.content.matchAll(/<img[^>]+src="([^"]+)"/gi)].map((m) => m[1]).filter((s) => /^(https?:)?\/\//.test(s)))];
  const map = new Map<string, string>();
  const fails: string[] = [];
  for (const [i, s] of srcs.entries()) {
    try {
      const f = await download(abs(s), join(dir, "detail", String(i + 1).padStart(2, "0")));
      map.set(s, `detail/${f.split(/[\\/]/).pop()}`);
    } catch (e) {
      fails.push(String((e as Error).message));
    }
  }
  const html = p.content.replace(/(<img[^>]+src=")([^"]+)(")/gi, (all, a, s, b) => (map.has(s) ? a + map.get(s) + b : all));
  writeFileSync(join(dir, "content.html"), `<!doctype html><meta charset="utf-8"><title>${p.name}</title>\n${html}`);
  writeFileSync(join(dir, "product.json"), JSON.stringify({ ...p, content: undefined, thumbs, detailImages: map.size }, null, 1));
  if (!thumbs.length && !p.content.trim()) throw new Error("썸네일과 상세 본문이 모두 비어 있음");
  if (fails.length) throw new Error(`본문 이미지 ${fails.length}/${srcs.length}장 실패 — ${fails[0]}`);
  writeFileSync(join(dir, "done.json"), JSON.stringify({ at: new Date().toISOString(), thumbs: thumbs.length, detailImages: map.size }));
  return { thumbs: thumbs.length, detail: map.size };
}

async function main() {
  const all = EXCEL ? fromExcel(EXCEL) : await fromApi();
  const list = all.filter((p) => !ONLY || ONLY.includes(p.no)).slice(0, LIMIT);
  const res: Record<Status, { ok: string[]; skip: string[]; fail: string[] }> = {
    nosale: { ok: [], skip: [], fail: [] },
    soldout: { ok: [], skip: [], fail: [] },
  };
  console.log(`대상 ${list.length}개 (숨김 ${list.filter((p) => p.status === "nosale").length} · 품절 ${list.filter((p) => p.status === "soldout").length}) → ${OUT}`);
  for (const p of list) {
    const label = `${p.no} ${p.name}`;
    const dir = join(OUT, KO[p.status], `${p.no}_${safe(p.name)}`);
    if (existsSync(join(dir, "done.json"))) { res[p.status].skip.push(`${label} (이미 받음)`); continue; }
    if (ON_SITE.has(p.no) && !INCLUDE_EXISTING) { res[p.status].skip.push(`${label} (이미 사이트에 있음)`); continue; }
    try {
      const r = await save(p, dir);
      res[p.status].ok.push(`${label} — 썸네일 ${r.thumbs} · 본문 이미지 ${r.detail}`);
      console.log(`✓ [${KO[p.status]}] ${label}`);
    } catch (e) {
      res[p.status].fail.push(`${label} — ${(e as Error).message}`);
      console.log(`✗ [${KO[p.status]}] ${label} — ${(e as Error).message}`);
    }
  }
  const lines = ["# 아임웹 숨김·품절 상품 내려받기 결과", `${new Date().toLocaleString("ko-KR")} · 출처: ${EXCEL ? "상품 전체 엑셀" : "아임웹 Open API"}`, ""];
  for (const s of ["nosale", "soldout"] as Status[]) {
    const r = res[s];
    lines.push(`## ${KO[s]} — 새로 가져옴 ${r.ok.length} · 건너뜀 ${r.skip.length} · 실패 ${r.fail.length}`);
    lines.push("", "### 새로 가져옴", ...r.ok.map((x) => `- ${x}`), "", "### 실패", ...(r.fail.length ? r.fail.map((x) => `- ${x}`) : ["- 없음"]), "", "### 건너뜀", ...r.skip.map((x) => `- ${x}`), "");
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.md"), lines.join("\n"));
  console.log(`\n결과: ${join(OUT, "report.md")}`);
  for (const s of ["nosale", "soldout"] as Status[]) console.log(`${KO[s]}: 새로 ${res[s].ok.length} · 건너뜀 ${res[s].skip.length} · 실패 ${res[s].fail.length}`);
}

main().catch((e) => {
  console.error("실패:", e.message ?? e);
  process.exit(1);
});
