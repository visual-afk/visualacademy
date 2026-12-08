/* 디자인 모드 게시본 — 관리자 화면·게시 API·고객 화면이 같이 쓰는 규칙 (브라우저에서도 import — 서버 전용 코드 금지) */
import type { ContentPageKey, PageContent } from "@/data/siteContent";

/** 콘텐츠 구조 버전 — DesignMode 의 LS v4 와 같은 숫자. 구조가 바뀌면 같이 올리고, 다른 숫자로 게시된 건 읽지 않는다 */
export const CONTENT_SCHEMA = 4;
/** 디자인 모드에서 게시하는 페이지 (수강 안내 guide 는 11.12부터 편집 안 함) */
export const PUBLISH_PAGES = ["main", "list", "detail", "about", "greeting", "my", "pay", "login"] as const;
export type PublishPage = (typeof PUBLISH_PAGES)[number];
export const isPublishPage = (k: unknown): k is PublishPage => typeof k === "string" && (PUBLISH_PAGES as readonly string[]).includes(k);
/** 게시본 한 페이지 최대 크기 — 사진은 주소만 담으므로 넉넉하다 */
export const MAX_CONTENT_BYTES = 300 * 1024;
export const CONTENT_IMAGE_PREFIX = "content/";

export type ContentVersion = { version: number; note: string; at: string; by: string | null; data: PageContent };
export type AdminContent = Record<PublishPage, { published: PageContent | null; version: number | null; versions: ContentVersion[] }>;

const kind = (v: unknown) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);

/**
 * 게시본을 기본값 위에 얹는다 — 영역(최상위 키)마다 모양(객체·배열·문자)이 같을 때만 게시본을 쓴다.
 * 순서는 기본값에 있는 영역만 남기고, 게시본에 없는 새 영역은 뒤에 붙인다. 노출 여부는 기본값 위에 덮어쓴다.
 */
export function mergeContent<T extends PageContent>(def: T, pub: unknown): T {
  if (!pub || typeof pub !== "object" || Array.isArray(pub)) return def;
  const p = upgrade1208(def, pub as Record<string, unknown>);
  const out: Record<string, unknown> = { ...def };
  for (const k of Object.keys(def)) {
    if (k === "order" || k === "visible") continue;
    if (k in p && kind(p[k]) === kind(def[k])) out[k] = p[k];
  }
  const known = new Set(def.order);
  const order = Array.isArray(p.order) ? (p.order as unknown[]).filter((x): x is string => typeof x === "string" && known.has(x)) : [];
  out.order = [...new Set([...order, ...def.order])];
  const vis = p.visible && typeof p.visible === "object" ? (p.visible as Record<string, unknown>) : {};
  out.visible = { ...def.visible, ...Object.fromEntries(Object.entries(vis).filter(([k, v]) => known.has(k) && typeof v === "boolean")) };
  return out as T;
}

/**
 * 홈페이지 12.08 수정 전에 게시된 내용 → 12.08 결정 사항을 한 번 얹는다 (그 밖의 문구·사진은 그대로).
 * 표시: 메인은 recruit.lines, 클래스 목록은 onlineRoad 가 없으면 12.08 전 게시본. 다시 게시하면 표시가 생겨 더는 바꾸지 않는다.
 */
function upgrade1208(def: PageContent, pub: Record<string, unknown>): Record<string, unknown> {
  const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
  /* 메인: 검색 예시 질문 삭제 · 안내 문구, VISUAL CLASS(설명 없음), 프로그램 꺼 둠, 온라인 배너를 프로그램 자리로 */
  if ("recruit" in def && "hero" in def) {
    const rec = obj(pub.recruit);
    if (!rec || "lines" in rec) return pub;
    const d = def as Record<string, Record<string, unknown>>;
    const hero = obj(pub.hero);
    const order = Array.isArray(pub.order) ? (pub.order as unknown[]).filter((x) => x !== "online") : null;
    if (order) {
      const i = order.indexOf("programs");
      order.splice(i < 0 ? order.length : i, 0, "online");
    }
    return {
      ...pub,
      ...(hero ? { hero: { ...Object.fromEntries(Object.entries(hero).filter(([k]) => k !== "suggest")), placeholder: d.hero.placeholder } } : {}),
      recruit: { ...rec, title: d.recruit.title, desc: d.recruit.desc, lines: {} },
      ...(order ? { order } : {}),
      visible: { ...(obj(pub.visible) ?? {}), programs: false },
    };
  }
  /* 클래스 목록: 로드맵 꺼 둠(클래스 목록 · 온라인 강의), 상태 탭·필터 → 클래스 버튼 4개 */
  if ("onlineRoad" in def) {
    if ("onlineRoad" in pub) return pub;
    return { ...pub, onlineRoad: false, filters: (def as Record<string, unknown>).filters, visible: { ...(obj(pub.visible) ?? {}), roadmap: false } };
  }
  return pub;
}

/** JSON 안에 남은 data: 사진 (예전 브라우저 저장본) */
export function hasInlineImage(v: unknown): boolean {
  if (typeof v === "string") return v.startsWith("data:");
  if (Array.isArray(v)) return v.some(hasInlineImage);
  if (v && typeof v === "object") return Object.values(v).some(hasInlineImage);
  return false;
}

/** 게시 전 확인 — 문제가 없으면 빈 문자열 */
export function validateContent(data: unknown): string {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "게시할 내용이 올바르지 않아요";
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.order) || !d.visible || typeof d.visible !== "object") return "게시할 내용이 올바르지 않아요 (영역 순서·노출)";
  if (hasInlineImage(d)) return "예전 방식으로 넣은 사진이 있어요. 그 사진을 다시 올린 뒤 게시해 주세요.";
  if (new TextEncoder().encode(JSON.stringify(d)).length > MAX_CONTENT_BYTES) return "내용이 너무 커요 (300KB 이하)";
  return "";
}

export type { ContentPageKey };
