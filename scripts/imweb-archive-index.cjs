// node archive-index.cjs "<보관함 폴더>" — 보관함 맨 위에 '목록 보기.html' 을 만든다 (썸네일·이름·이미지 수·상세 보기 링크)
/* eslint-disable @typescript-eslint/no-require-imports -- node 로 바로 실행하는 CommonJS 스크립트 */
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const enc = (p) => p.split("/").map(encodeURIComponent).join("/");
let sections = "";
let total = 0;
for (const st of ["숨김", "품절"]) {
  const dir = path.join(root, st);
  if (!fs.existsSync(dir)) continue;
  const items = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "product.json")))
    .map((d) => {
      const p = JSON.parse(fs.readFileSync(path.join(dir, d, "product.json"), "utf8"));
      const files = fs.readdirSync(path.join(dir, d));
      const thumb = files.find((f) => f.startsWith("thumb-1"));
      const ok = files.includes("done.json");
      return { d, p, thumb, ok };
    })
    .sort((a, b) => b.p.no - a.p.no);
  total += items.length;
  sections += `<h2>${st} <small>${items.length}개</small></h2><div class="grid">` + items.map(({ d, p, thumb, ok }) => {
    const base = `${st}/${d}`;
    return `<a class="card${ok ? "" : " bad"}" href="${enc(base)}/content.html" target="_blank">
      <div class="th">${thumb ? `<img loading="lazy" src="${enc(base + "/" + thumb)}" alt="">` : "<span>썸네일 없음</span>"}</div>
      <p class="no">아임웹 ${p.no}${ok ? "" : " · 일부 실패"}</p><p class="nm">${esc(p.name)}</p>
      <p class="ct">본문 이미지 ${p.detailImages ?? 0}장</p></a>`;
  }).join("") + `</div>`;
}
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>아임웹 강의 보관함</title>
<style>body{margin:0;padding:32px 24px 60px;font-family:'Pretendard','Malgun Gothic',sans-serif;background:#f5f6f5;color:#14161a}
h1{font-size:28px;margin:0 0 6px}p.lead{margin:0 0 24px;color:#5b615a;font-size:14px;line-height:1.6}h2{font-size:22px;margin:32px 0 14px}h2 small{font-size:14px;color:#8b9089;font-weight:400}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:14px}.card{display:block;background:#fff;border-radius:16px;overflow:hidden;text-decoration:none;color:inherit}
.card.bad{outline:2px solid #ff575a}.th{aspect-ratio:1;background:#eceeec;display:flex;align-items:center;justify-content:center;color:#8b9089;font-size:12px}.th img{width:100%;height:100%;object-fit:cover}
.card p{margin:0;padding:0 12px}.no{font-size:12px;color:#8b9089;padding-top:10px!important}.nm{font-size:14px;font-weight:700;line-height:1.4;margin:4px 0!important}.ct{font-size:12px;color:#5b615a;padding-bottom:12px!important}</style></head>
<body><h1>아임웹 강의 보관함</h1><p class="lead">아임웹에서 숨김·품절 상태인 강의 ${total}개의 썸네일과 상세페이지를 보관해 둔 곳이에요. 카드를 누르면 상세페이지가 그대로 열려요.<br>강의를 다시 열 때: 그 강의 폴더의 <b>thumb-1</b> 을 썸네일로, <b>detail</b> 폴더 이미지를 상세 이미지로 관리자 '콘텐츠 관리'에 올리면 돼요. (출처: 아임웹 상품 전체 엑셀 2026-11-17)</p>${sections}</body></html>`;
fs.writeFileSync(path.join(root, "목록 보기.html"), html);
console.log("목록 보기.html 생성 ·", total, "개");
