/*
 * 아임웹 '상품 전체' 엑셀(.xlsx) → JSON. 숨김·판매종료 상품은 아임웹 페이지가 열리지 않아서, 엑셀의 대표이미지·상세정보를 쓴다.
 * 출력: { "상품번호": { name, status, thumb, html } }
 *   - .local-preview/imweb-export.json (기본) → scripts/build-local-preview.ts 가 썸네일·상세 본문 대신 쓴다
 *   - --details <파일> 을 주면 import-imweb-details.ts 가 받는 { "상품번호": html } 형식도 같이 쓴다
 * 실행: node scripts/imweb-excel-to-json.mjs "<상품_전체_….xlsx>" [--details out.json]
 * 외부 라이브러리 없이 xlsx(zip)를 직접 푼다 — 엑셀 셀은 32,767자에서 잘리므로 긴 본문은 끝이 빠질 수 있다.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

const [file, ...rest] = process.argv.slice(2);
if (!file) {
  console.error('사용법: node scripts/imweb-excel-to-json.mjs "<상품_전체.xlsx>" [--details out.json]');
  process.exit(1);
}
const detailsOut = rest[0] === "--details" ? rest[1] : null;

/** zip 안의 파일 하나를 꺼낸다 (중앙 디렉터리 기준) */
function unzip(buf, name) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = buf.readUInt32LE(eocd + 16);
  const count = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const n = buf.toString("utf8", p + 46, p + 46 + nameLen);
    if (n === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      return (method === 0 ? data : inflateRawSync(data)).toString("utf8");
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

const dec = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");
const col = (ref) => [...ref.match(/^[A-Z]+/)[0]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

const zip = readFileSync(file);
const sheet = unzip(zip, "xl/worksheets/sheet1.xml");
if (!sheet) throw new Error("엑셀에서 첫 시트를 찾지 못했어요");
const shared = (() => {
  const x = unzip(zip, "xl/sharedStrings.xml");
  return x ? [...x.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => dec([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""))) : [];
})();

const rows = [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((rm) => {
  const row = [];
  for (const cm of rm[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const inner = cm[3] || "";
    const t = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join("");
    const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
    row[col(cm[1])] = / t="s"/.test(cm[2]) ? (shared[+v] ?? "") : dec(t || v);
  }
  return row;
});

const head = rows[0];
const at = (label) => {
  const i = head.indexOf(label);
  if (i < 0) throw new Error(`엑셀에 '${label}' 칸이 없어요`);
  return i;
};
const C = { idx: at("상품번호"), name: at("상품명"), status: at("판매상태"), html: at("상품상세정보"), thumb: at("대표이미지URL") };

const out = {};
for (const r of rows.slice(1)) {
  const idx = r[C.idx];
  if (!idx) continue;
  out[idx] = { name: r[C.name] ?? "", status: r[C.status] ?? "", thumb: r[C.thumb] ?? "", html: r[C.html] ?? "" };
}
mkdirSync(".local-preview", { recursive: true });
writeFileSync(".local-preview/imweb-export.json", JSON.stringify(out, null, 1));
const n = Object.keys(out).length;
console.log(`상품 ${n}개 → .local-preview/imweb-export.json (대표이미지 ${Object.values(out).filter((x) => x.thumb).length}개, 상세 ${Object.values(out).filter((x) => x.html.trim()).length}개)`);
if (detailsOut) {
  writeFileSync(detailsOut, JSON.stringify(Object.fromEntries(Object.entries(out).filter(([, x]) => x.html.trim()).map(([k, x]) => [k, x.html])), null, 1));
  console.log(`import-imweb-details.ts 용 → ${detailsOut}`);
}
