import { intentMap, searchIndex, stopWords, synonyms, type SearchItem } from "@/data/searchIndex";
import { RULE_CLASSES } from "@/data/searchRules";
import { ROUTES } from "@/data/site";
import { matchRules } from "@/lib/searchRules";

/** 히어로 검색에 넘기는 실제 클래스 정보 (DB) — 이름·소개를 최신으로 보여주고, 숨김 클래스는 뺀다 */
export interface SearchClassInfo {
  slug: string;
  name: string;
  summary: string;
}

export interface SearchResult {
  kind: "intent" | "compare" | "results" | "empty";
  tag: string;
  text: string;
  items: SearchItem[];
}

const synonymKeys = Object.keys(synonyms).sort((a, b) => b.length - a.length);

function normalize(q: string): string {
  q = q.toLowerCase().replace(/[?？!.,~]/g, " ").trim();
  for (const k of synonymKeys) {
    if (q.includes(k.toLowerCase())) q += " " + synonyms[k];
  }
  return q;
}

function tokenize(q: string): string[] {
  let toks = normalize(q).split(/\s+/).filter(Boolean);
  toks = toks.filter((t) => !stopWords.includes(t));
  toks = toks
    .map((t) => t.replace(/(은|는|이|가|을|를|도|에|의|로|으로|에서|인데|이요|요)$/, ""))
    .filter((t) => t.length >= 2 || /^\d$/.test(t) || searchIndex.some((i) => i.tags.includes(t)));
  return [...new Set(toks)];
}

function findByTitle(t: string) {
  return searchIndex.find((i) => i.title === t);
}

/** 비교형 질문: "레벨2 vs 레벨3", "레벨 2랑 3 차이" → 두 항목을 나란히 */
function detectCompare(q: string): SearchItem[] | null {
  const m = q.match(/레벨\s*([1-4])[^\d]{0,6}([1-4])/);
  if (m && /(차이|비교|vs|VS|랑|와|과|뭐가)/.test(q) && m[1] !== m[2]) {
    return [findByTitle("디자이너의 정석 레벨 " + m[1]), findByTitle("디자이너의 정석 레벨 " + m[2])].filter(
      (x): x is SearchItem => Boolean(x),
    );
  }
  return null;
}

function searchContent(q: string): SearchItem[] {
  const toks = tokenize(q);
  if (!toks.length) return [];
  return searchIndex
    .map((item) => {
      const title = item.title.toLowerCase().replace(/\s/g, "");
      const snip = item.snippet.toLowerCase().replace(/\s/g, "");
      const tags = item.tags.map((t) => t.toLowerCase());
      let score = 0;
      for (const tok of toks) {
        const t = tok.replace(/\s/g, "");
        if (title.includes(t)) score += 3;
        if (tags.some((g) => g === t)) score += 3;
        else if (tags.some((g) => g.includes(t) || (g.length >= 2 && t.includes(g)))) score += 2;
        if (snip.includes(t)) score += 1;
      }
      return { item, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.item)
    .slice(0, 6);
}

/** 가지치기 규칙(src/data/searchRules.ts)에 걸리면 그 수업들로 답한다 */
function searchRules(q: string, classes?: SearchClassInfo[]): SearchResult | null {
  const m = matchRules(q);
  if (!m) return null;
  const items = m.classes
    .map((key): SearchItem | null => {
      const { slug, title } = RULE_CLASSES[key];
      const live = classes?.find((c) => c.slug === slug);
      if (classes?.length && !live) return null; // DB 에서 숨김·삭제된 수업
      return {
        type: "클래스",
        title: live?.name ?? title,
        snippet: live?.summary ?? "",
        tags: [],
        href: ROUTES.classDetail(slug),
      };
    })
    .filter((x): x is SearchItem => Boolean(x));
  if (!items.length) return null;
  const words = m.words.slice(0, 3).map((w) => `'${w}'`).join(", ");
  return {
    kind: "results",
    tag: `추천 수업 ${items.length}개`,
    text: m.fromKeyboard
      ? `한/영 키를 바꿔서 ${words}(으)로 찾았어요. 관련 수업이에요.`
      : `${words} 관련 수업이에요.`,
    items,
  };
}

export function runSearch(raw: string, classes?: SearchClassInfo[]): SearchResult | null {
  const q = raw.trim();
  if (!q) return null;

  // 레벨 비교 질문("레벨2 vs 3")이 먼저, 그다음 가지치기 규칙
  const cmp = detectCompare(q);
  if (cmp && cmp.length === 2) {
    return { kind: "compare", tag: "레벨 비교", text: "두 레벨의 대상·일정·수강료를 나란히 비교해보세요.", items: cmp };
  }
  const rule = searchRules(q, classes);
  if (rule) return rule;

  const intent = intentMap[q];
  if (intent) {
    return {
      kind: "intent",
      tag: intent.tag,
      text: intent.text,
      items: intent.titles.map(findByTitle).filter((x): x is SearchItem => Boolean(x)),
    };
  }
  const results = searchContent(q);
  if (results.length) {
    return { kind: "results", tag: `검색 결과 ${results.length}건`, text: `"${q}"로 찾은 결과예요.`, items: results };
  }
  return {
    kind: "empty",
    tag: "검색 결과 없음",
    text: `"${q}"에 대한 결과를 찾지 못했어요. 비슷한 클래스명이나 궁금한 점을 다시 입력해보세요.`,
    items: [],
  };
}
