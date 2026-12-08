/*
 * 로컬 미리보기용 — Supabase 키 없이도 아임웹에서 옮긴 실제 클래스(썸네일·상세 본문)를 localhost 에서 보이게 한다.
 * 아임웹 공개 페이지에서 직접 받아 .local-preview/classes.json 에 저장한다 (깃에는 안 올라감).
 * 키(.env.local)가 있으면 api.ts 는 이 파일을 무시하고 실제 DB 를 읽는다.
 * 목록·상품번호는 import-imweb-classes.ts / import-imweb-soldout.ts 와 같다.
 * 숨김·판매종료 상품은 아임웹 페이지가 안 열리므로, scripts/imweb-excel-to-json.mjs 로 만든
 * .local-preview/imweb-export.json(상품 전체 엑셀)이 있으면 대표이미지·상세정보를 거기서 채운다.
 * 실행: node node_modules/tsx/dist/cli.mjs scripts/build-local-preview.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sanitizeDetailHtml } from "@/lib/detailHtml";
import type { AcademyClass } from "@/lib/types";

/* 기존 아임웹 사이트의 아임웹 기본 주소 — 도메인(visualacademy.co.kr·trifield.co.kr)은 새 사이트로 옮겨 가므로 이 주소를 쓴다 */
const SITE = "https://ygyg042225861.imweb.me";
const CDN = "https://cdn-optimized.imweb.me/upload/S202410020e0356ad714a1/";

type Row = Omit<AcademyClass, "id" | "day" | "time" | "place" | "date" | "capacity" | "applied" | "cert" | "noob" | "step" | "taxType"> & {
  idx: number; thumb?: string; day?: string; place?: string; step?: AcademyClass["step"]; noob?: boolean;
};

const ON_SALE: Row[] = [
  { idx: 208, slug: "owner-auto", name: "미용실 오토사장반", cat: "경영", field: "경영·마케팅", target: "원장·창업", type: "online", price: 3900000, months: 9, thumb: "63c334a281ea7.png", summary: "내 몸을 갈아 넣지 않아도 매장이 돌아가는 미용실 운영 시스템" },
  { idx: 203, slug: "2000-plan", name: "이천플랜 : 시그니처 하나로 만드는 매출 공식", cat: "온라인", field: "경영·마케팅", target: "디자이너", type: "online", price: null, months: 6, thumb: "da940793e4119.png", summary: "18년 미용생활, 시그니처 하나로 건물주가 된 헤어디자이너의 '6각형 공식'" },
  { idx: 193, slug: "trifield-seminar", name: "트리필드 세미나 : 다중환원 펌", cat: "세미나", field: "펌·매직", target: "디자이너", type: "waitlist", price: 50000, place: "강남 본원", thumb: "b52c7d78d486c.png", summary: "일반머리부터 복구머리까지, 다중환원으로 실패 없는 펌 결과물을 만드는 세미나 (참석자 트리필드 제품 랜덤 증정)" },
  { idx: 51, slug: "hair-science-analyst", name: "모발 과학 분석사 교육 (4주)", cat: "특강", field: "모발과학", target: "디자이너", type: "waitlist", price: 1200000, weeks: 4, day: "수", place: "강남 본원", thumb: "9ddaa570f2670.png", summary: "손상모·강곱슬에 특화된 전문 디자이너로 성장하는 모발 과학 4주 과정 (매주 수요일)" },
  { idx: 3, slug: "softening-perm", name: "손상모 연화 펌 교육", cat: "특강", field: "펌·매직", target: "디자이너", type: "waitlist", price: 250000, place: "강남 본원", thumb: "9494f7cc9a0fc.png", summary: "복구의 신 지성 원장의 7,000건 시술 경험으로 배우는 고난이도 연화 실전 노하우" },
  { idx: 155, slug: "level-1", name: "1레벨 교육 : 헤어디자이너의 첫 스텝", cat: "정석", field: "커트", target: "입문", type: "upcoming", price: null, step: 1, level: 1, noob: true, place: "강남 본원", thumb: "22063fff9bee2.png", summary: "단순한 기술 연습을 넘어, 고객을 이해하고 실전에서 성장하는 디자이너의 첫 단계" },
  { idx: 161, slug: "level-2", name: "2레벨 교육 : 디자이너다운 감각을 키워요", cat: "정석", field: "커트", target: "디자이너", type: "upcoming", price: null, step: 2, level: 2, place: "강남 본원", thumb: "3bddf53f6d17f.png", summary: "디자이너다운 감각을 키우는 두 번째 단계" },
  { idx: 214, slug: "level-3", name: "3레벨 교육 : 스타일 마스터", cat: "정석", field: "커트", target: "디자이너", type: "upcoming", price: null, step: 3, level: 3, place: "강남 본원", thumb: "882a7b854b4ce.png", summary: "나만의 스타일을 완성해가는 시간" },
  { idx: 163, slug: "level-4", name: "4레벨 교육 : 프로페셔널 디자이너로 도약하는 마지막 관문", cat: "정석", field: "커트", target: "디자이너", type: "upcoming", price: null, step: 4, level: 4, place: "강남 본원", thumb: "89f8f4cd3332d.png", summary: "프로페셔널 디자이너로 도약하는 마지막 관문" },
];

type Cat = "특강" | "경영";
type Field = AcademyClass["field"];
/* [아임웹 상품번호, 이름, 분류, 분야, 가격, 개설 대기 여부] — import-imweb-soldout.ts 와 같음 */
const SOLDOUT: [number, string, Cat, Field, number, boolean?][] = [
  [199, "미디엄 투섹션 레이어트 실습교육", "특강", "커트", 30000],
  [196, "복구펌의 시술 설계방법 모두 알려드립니다.", "특강", "펌·매직", 150000],
  [194, "해외 SNS 알고리즘을 타고 싶으신가요? 이 전략만 있으면 가능합니다.", "경영", "경영·마케팅", 70000],
  [191, "달밤의 뿌리탈색+얼룩제거+바가지염색", "특강", "컬러", 200000],
  [190, "SNS 수익화 강의", "경영", "경영·마케팅", 50000],
  [187, "블로그 마케팅 강의", "경영", "경영·마케팅", 199000],
  [185, "SNS 성장 교육", "경영", "경영·마케팅", 90000],
  [184, "업세일즈 교육", "경영", "경영·마케팅", 200000],
  [178, "광고비 500만 원 없이도 매출이 자라는 매장의 설계 전략", "경영", "경영·마케팅", 100000],
  [171, "허쉬컷 커트 교육", "특강", "커트", 100000],
  [170, "미용실 경영교육 : 소수정예 심화 경영 컨설팅", "경영", "경영·마케팅", 800000],
  [168, "디자인 탈색 교육", "특강", "컬러", 220000],
  [140, "탈색, 염색 교육 : 극손상모 얼룩제거", "특강", "컬러", 150000],
  [139, "미용실 경영교육 : 구조로 매출을 만드는 면담법", "경영", "경영·마케팅", 70000],
  [129, "헤어디자이너 AI 교육", "경영", "경영·마케팅", 70000],
  [126, "마진률 80% 포인트 붙임머리 원데이 실습 클래스", "특강", "컬러", 220000],
  [124, "미용실 노무교육", "경영", "경영·마케팅", 30000],
  [112, "미용실 CS 교육", "경영", "경영·마케팅", 70000],
  [111, "시니어컷&사모님컷 커트 교육", "특강", "커트", 150000],
  [106, "구름펌 디자인&시술 펌 교육", "특강", "펌·매직", 100000, true],
  [103, "블랑컷 실습 커트 교육", "특강", "커트", 100000],
  [92, "헤드스파 실무 교육", "특강", "모발과학", 100000],
  [82, "탈색, 염색 교육 : 블랙빼기", "특강", "컬러", 150000],
  [57, "퍼스널 컬러 진단 교육", "특강", "컬러", 500000],
  [14, "블로그 AI 마케팅 교육", "경영", "경영·마케팅", 150000],
  [5, "혼자서도 가능한 뿌리탈색 가발 실습 컬러 교육", "특강", "컬러", 250000],
  [4, "헤어디자이너 기초 모발 과학 교육", "특강", "모발과학", 250000],
];

/* import-imweb-details.ts 와 같은 정리: 쇼핑몰 공통 꼬리말·결제 안내 문구 제거 */
function stripShopFooter(html: string): string {
  const at = html.indexOf("<strong>고객센터</strong>");
  let out = html;
  if (at >= 0 && html.indexOf("배송안내", at) > 0) out = html.slice(0, html.lastIndexOf("<p", at));
  return out.replace(/(\s*<p>\s*<br>\s*<\/p>)+\s*$/, "");
}
const NOTICE = [
  /결제\s*(완료)?\s*후.{0,30}3일.{0,40}(보내드립니다|발송됩니다)?/,
  /안내사항을\s*(보내드립니다|발송됩니다)/,
  /\*?\s*못\s*받으신\s*(경우|분은)/,
  /카카오채널\s*\[비주얼\s*아카데미\]\s*로\s*(연락주세요|보내주세요)/,
  /문의사항은\s*카카오채널\s*\[비주얼아카데미\]\s*로\s*연락주세요/,
  /혹시\s*못\s*받으셨다면\s*010-2755-7452/,
];
function stripPaymentNotice(html: string): string {
  return html.replace(/<p\b[^>]*>((?:(?!<\/p>)[\s\S])*)<\/p>/g, (all, inner: string) => {
    if (/<img|<iframe/i.test(inner)) return all;
    const text = inner.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    return text && NOTICE.some((re) => re.test(text)) ? "" : all;
  });
}

/* 로컬 미리보기는 이미지를 옮기지 않고 아임웹 주소 그대로 쓴다 (https 만 허용) */
const clean = (raw: string) => stripPaymentNotice(stripShopFooter(sanitizeDetailHtml(raw, (s) => (/^https:\/\//.test(s) ? s : null))));

/** 판매 중인 상품 페이지 — 상세 본문과 지금 대표이미지(og:image, 크기 지정 ?w= 는 뗀다) */
async function fetchPage(idx: number): Promise<{ html: string | null; thumb: string | null }> {
  const res = await fetch(`${SITE}/shop_view/?idx=${idx}`);
  if (!res.ok) return { html: null, thumb: null };
  const page = await res.text();
  const m = page.match(/<template id="prodDetailPC">([\s\S]*?)<\/template>/);
  const og = page.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/)?.[1] ?? null;
  return { html: m && m[1].trim() ? clean(m[1]) : null, thumb: og && /^https:\/\//.test(og) ? og.replace(/\?.*$/, "") : null };
}

/** 상품 전체 엑셀에서 뽑은 값 — { 상품번호: { thumb, html } } */
type ExcelRow = { thumb?: string; html?: string };
const EXPORT = ".local-preview/imweb-export.json";
const excel: Record<string, ExcelRow> = existsSync(EXPORT) ? JSON.parse(readFileSync(EXPORT, "utf8")) : {};

async function main() {
  const out: (AcademyClass & { detail?: { detailHtml: string } })[] = [];
  const rows: Row[] = [
    ...ON_SALE,
    ...SOLDOUT.map(([idx, name, cat, field, price, waitlist]): Row => ({
      idx, slug: `imweb-${idx}`, name, cat, field, price, summary: "",
      target: cat === "경영" ? "원장·창업" : "디자이너", type: "waitlist",
      ...(waitlist ? {} : { saleStatus: "soldout" as const }),
    })),
  ];
  for (const [i, r] of rows.entries()) {
    const { idx, thumb, day, place, step, noob, ...rest } = r;
    const ex = excel[String(idx)];
    /* 페이지 본문이 우선(엑셀은 긴 본문이 잘림), 안 열리면 엑셀 상세정보 */
    const page = await fetchPage(idx);
    const fetched = page.html;
    const fromExcel = !fetched && ex?.html?.trim() ? clean(ex.html).trim() : "";
    const html = fetched || fromExcel || null;
    /* 썸네일: 페이지가 열리면(판매 중) 지금 대표이미지, 아니면 아임웹 CDN 원본 → 엑셀 대표이미지 순 */
    const thumbUrl = page.thumb || (thumb ? CDN + thumb : ex?.thumb || null);
    out.push({
      ...rest, id: 101 + i, day: day ?? null, time: null, place: place ?? null, date: null, capacity: null,
      applied: r.type === "upcoming" ? null : 0, cert: false, noob: noob ?? false, step: step ?? null, taxType: "taxable",
      ...(thumbUrl ? { images: { thumb: thumbUrl } } : {}),
      ...(html ? { detail: { detailHtml: html } } : {}),
    } as AcademyClass & { detail?: { detailHtml: string } });
    console.log(`${html ? "✓" : "-"} ${r.name}${html ? (fromExcel ? " (엑셀 본문)" : "") : " (상세 본문 없음)"}${thumbUrl ? "" : " (썸네일 없음)"}`);
  }
  mkdirSync(".local-preview", { recursive: true });
  writeFileSync(".local-preview/classes.json", JSON.stringify(out, null, 1));
  console.log(`\n${out.length}개 → .local-preview/classes.json (썸네일 ${out.filter((c) => c.images?.thumb).length}개 · 상세 본문 ${out.filter((c) => c.detail).length}개)`);
}

main().catch((e) => {
  console.error("실패:", e.message ?? e);
  process.exit(1);
});
