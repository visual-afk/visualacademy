/*
 * 히어로 검색 규칙 매칭 — src/data/searchRules.ts 의 "검색어 → 뜨는 수업" 을 문장 속에서 찾는다.
 * 긴 단어부터 찾고, 이미 찾은 자리와 겹치는 짧은 단어는 건너뛴다
 * (예: '복구매직' 을 찾았으면 그 안의 '매직' 은 따로 세지 않음).
 */
import { KEYWORD_RULES, RULE_CLASSES, TYPO_RULES, type RuleClass } from "@/data/searchRules";

const ORDER = Object.keys(RULE_CLASSES) as RuleClass[];
const KO_NUM: Record<string, string> = { 일: "1", 이: "2", 삼: "3", 사: "4" };

/** 띄어쓰기·기호·대소문자 무시, 숫자↔한글 통일 (2000=2천=이천, 레벨1=일레벨=1레벨) */
export function normalizeQuery(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, "")
    .replace(/2000|2천/g, "이천")
    .replace(/레벨([1-4])/g, "$1레벨")
    .replace(/([일이삼사])레벨/g, (_, k: string) => KO_NUM[k] + "레벨");
}

const split = (s: string, sep: RegExp) => s.split(sep).map((w) => w.trim()).filter(Boolean);

interface Entry {
  key: string;
  label: string;
  classes: Set<RuleClass>;
}

/** 정규화한 단어 → 수업들 (오타는 바른 말의 수업을 그대로 물려받는다) */
const ENTRIES: Entry[] = (() => {
  const map = new Map<string, Entry>();
  const add = (word: string, label: string, classes: Iterable<RuleClass>) => {
    const key = normalizeQuery(word);
    if (!key) return;
    const e = map.get(key) ?? { key, label, classes: new Set<RuleClass>() };
    for (const c of classes) e.classes.add(c);
    map.set(key, e);
  };
  for (const [classes, words] of KEYWORD_RULES) for (const w of split(words, /,/)) add(w, w, classes);

  const typoEntries: [string, string, RuleClass[]][] = [];
  for (const [wrongs, rights] of TYPO_RULES) {
    const targets = split(rights, /·/);
    const classes = targets.flatMap((t) => [...(map.get(normalizeQuery(t))?.classes ?? [])]);
    for (const w of split(wrongs, /,/)) typoEntries.push([w, targets[0], classes]);
  }
  // 오타 단어가 원래 규칙에도 있으면(예: 컷·연화제) 원래 이름표를 유지한다
  for (const [w, label, classes] of typoEntries) add(w, map.has(normalizeQuery(w)) ? w : label, classes);

  return [...map.values()].sort((a, b) => b.key.length - a.key.length);
})();

/* ── 한/영 안 바꾸고 친 말 → 한글 (두벌식) ── */
const KEY_JAMO: Record<string, string> = {
  q: "ㅂ", w: "ㅈ", e: "ㄷ", r: "ㄱ", t: "ㅅ", y: "ㅛ", u: "ㅕ", i: "ㅑ", o: "ㅐ", p: "ㅔ",
  a: "ㅁ", s: "ㄴ", d: "ㅇ", f: "ㄹ", g: "ㅎ", h: "ㅗ", j: "ㅓ", k: "ㅏ", l: "ㅣ",
  z: "ㅋ", x: "ㅌ", c: "ㅊ", v: "ㅍ", b: "ㅠ", n: "ㅜ", m: "ㅡ",
  Q: "ㅃ", W: "ㅉ", E: "ㄸ", R: "ㄲ", T: "ㅆ", O: "ㅒ", P: "ㅖ",
};
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const V2: Record<string, string> = { ㅗㅏ: "ㅘ", ㅗㅐ: "ㅙ", ㅗㅣ: "ㅚ", ㅜㅓ: "ㅝ", ㅜㅔ: "ㅞ", ㅜㅣ: "ㅟ", ㅡㅣ: "ㅢ" };
const J2: Record<string, string> = { ㄱㅅ: "ㄳ", ㄴㅈ: "ㄵ", ㄴㅎ: "ㄶ", ㄹㄱ: "ㄺ", ㄹㅁ: "ㄻ", ㄹㅂ: "ㄼ", ㄹㅅ: "ㄽ", ㄹㅌ: "ㄾ", ㄹㅍ: "ㄿ", ㄹㅎ: "ㅀ", ㅂㅅ: "ㅄ" };
const isV = (c?: string) => !!c && JUNG.includes(c);
const isC = (c?: string) => !!c && CHO.includes(c);

export function engToHangul(s: string): string {
  const j = [...s].map((ch) => KEY_JAMO[ch] ?? KEY_JAMO[ch.toLowerCase()] ?? ch);
  let out = "";
  let i = 0;
  while (i < j.length) {
    if (!isC(j[i]) || !isV(j[i + 1])) {
      out += j[i++];
      continue;
    }
    const cho = j[i];
    let v = j[i + 1];
    i += 2;
    if (V2[v + j[i]]) v = V2[v + j[i++]];
    let jong = "";
    if (JONG.includes(j[i]) && isC(j[i]) && !isV(j[i + 1])) {
      jong = j[i++];
      if (J2[jong + j[i]] && !isV(j[i + 1])) jong = J2[jong + j[i++]];
    }
    out += String.fromCharCode(0xac00 + (CHO.indexOf(cho) * 21 + JUNG.indexOf(v)) * 28 + JONG.indexOf(jong));
  }
  return out;
}

export interface RuleMatch {
  /** 점수 높은 순 (같으면 강의 목록 순) */
  classes: RuleClass[];
  /** 찾은 단어 (오타는 바른 말로) */
  words: string[];
  /** 한/영 자판을 바꿔서 찾았는지 */
  fromKeyboard: boolean;
}

function matchNormalized(q: string): Omit<RuleMatch, "fromKeyboard"> | null {
  const used = new Array<boolean>(q.length).fill(false);
  const score = new Map<RuleClass, number>();
  const words: string[] = [];
  for (const e of ENTRIES) {
    for (let at = q.indexOf(e.key); at >= 0; at = q.indexOf(e.key, at + 1)) {
      if (used.slice(at, at + e.key.length).some(Boolean)) continue;
      used.fill(true, at, at + e.key.length);
      if (!words.includes(e.label)) words.push(e.label);
      for (const c of e.classes) score.set(c, (score.get(c) ?? 0) + e.key.length);
    }
  }
  if (!score.size) return null;
  const classes = [...score.keys()].sort((a, b) => score.get(b)! - score.get(a)! || ORDER.indexOf(a) - ORDER.indexOf(b));
  return { classes, words };
}

/** 검색어(문장 가능)에서 가지치기 규칙에 걸리는 수업을 찾는다 */
export function matchRules(raw: string): RuleMatch | null {
  const direct = matchNormalized(normalizeQuery(raw));
  if (direct) return { ...direct, fromKeyboard: false };
  if (/[a-z]/i.test(raw)) {
    const conv = matchNormalized(normalizeQuery(engToHangul(raw)));
    if (conv) return { ...conv, fromKeyboard: true };
  }
  return null;
}
