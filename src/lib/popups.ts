/* 팝업 · 프로모션 — 관리자 화면(Popups.tsx)·관리자 API·고객 API 가 같이 쓰는 규칙 (브라우저에서도 import 하므로 서버 전용 코드 금지).
   시간은 모두 한국 시간(KST) 입력 → timestamptz 저장. */

export type PageKind = "home" | "all" | "path" | "course";
export type Pos = "c" | "tl" | "tr" | "bl" | "br";
export type CloseKind = "x" | "today" | "none";
export type Img = { url: string; name: string };

/** 관리자 등록 화면의 입력값 모양 (날짜·시간은 KST 문자열) */
export type PopupForm = {
  id: number;
  title: string;
  sd: string; // 시작 날짜 YYYY-MM-DD
  st: string; // 시작 시간 HH:mm
  ed: string; // 종료 날짜
  et: string; // 종료 시간
  noEnd: boolean;
  prio: string; // 비우면 미지정
  pc: boolean;
  mo: boolean;
  page: PageKind;
  path: string;
  courseId: number | null;
  who: "all" | "member";
  form: "layer" | "banner";
  foot: boolean;
  close: CloseKind;
  pos: Pos;
  img: Img | null;
  imgMo: Img | null;
  link: string;
  blank: boolean;
  width: string;
  on: boolean;
};

/** DB 행 (popups 테이블) */
export type PopupRow = {
  id: number;
  title: string;
  starts_at: string;
  ends_at: string | null;
  image_url: string;
  image_mobile_url: string | null;
  link_url: string | null;
  link_new_tab: boolean;
  show_pc: boolean;
  show_mobile: boolean;
  page_kind: PageKind;
  page_path: string | null;
  class_id: number | null;
  audience: "all" | "member";
  form: "layer" | "banner";
  pc_position: Pos;
  pc_width: number;
  show_footer: boolean;
  close_button: CloseKind;
  priority: number | null;
  enabled: boolean;
  created_at: string;
};

/** 고객 화면에 내려보내는 팝업 (필요한 것만) */
export type LivePopup = {
  id: number;
  form: "layer" | "banner";
  image: string;
  link: string | null;
  newTab: boolean;
  pos: Pos;
  width: number;
  footer: boolean;
  close: CloseKind;
};

export const POPUP_IMAGE_PREFIX = "popups/";
export const MAX_POPUP_IMAGE_BYTES = 2 * 1024 * 1024;

const KST = 9 * 3600 * 1000;

/** 한국 시간 날짜+시간 → 시각(ms). 날짜가 없거나 잘못되면 null */
export function at(date: string, time: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time || "00:00").split(":").map(Number);
  const t = Date.UTC(y, m - 1, d, hh || 0, mm || 0) - KST;
  return Number.isNaN(t) ? null : t;
}
/** 시각(ms) → 한국 날짜·시간 */
export function kstParts(ms: number) {
  const s = new Date(ms + KST).toISOString();
  return { ymd: s.slice(0, 10), hm: s.slice(11, 16) };
}

/** 이동 주소 — 사이트 안 주소(/…) 또는 http(s) 만 */
const okLink = (u: string) => /^\/(?!\/)/.test(u) || /^https?:\/\/[^\s]+$/i.test(u);
/** 이미지 주소 — 사이트 안 파일(/…) 또는 https */
const okImage = (u: string) => /^\/(?!\/)/.test(u) || /^https:\/\/[^\s]+$/i.test(u);

/** 저장 전 확인 — 화면과 서버가 같은 규칙. 문제가 없으면 빈 문자열 */
export function validatePopup(p: PopupForm): string {
  const s = at(p.sd, p.st);
  const e = p.noEnd ? null : at(p.ed, p.et);
  if (!p.title.trim()) return "제목을 입력해 주세요.";
  if (p.title.trim().length > 40) return "제목은 40자 이내로 입력해 주세요.";
  if (!p.img) return "이미지를 올려 주세요.";
  if (!okImage(p.img.url) || (p.imgMo && !okImage(p.imgMo.url))) return "이미지를 다시 올려 주세요.";
  if (s == null) return "시작 날짜를 정해 주세요.";
  if (!p.noEnd && e == null) return "종료 날짜를 정하거나 \"종료일 없이 계속 노출\"을 선택해 주세요.";
  if (e != null && e <= s) return "종료 시각이 시작 시각보다 뒤여야 해요.";
  if (!p.pc && !p.mo) return "대상 기기를 하나 이상 선택해 주세요.";
  if (p.page === "path" && !p.path.trim()) return "노출할 페이지 주소를 입력해 주세요.";
  if (p.page === "path" && !p.path.trim().startsWith("/")) return "노출할 페이지 주소는 /로 시작해야 해요. 예) /classes";
  if (p.page === "course" && p.courseId == null) return "팝업을 띄울 강의를 골라 주세요.";
  if (p.prio && (+p.prio < 1 || +p.prio > 99)) return "우선순위는 1~99 사이로 입력해 주세요.";
  if (p.link.trim() && !okLink(p.link.trim())) return "이동할 주소는 /로 시작하거나 https:// 로 시작해야 해요.";
  if (p.form === "layer" && p.close === "none" && !p.foot) return "닫기(×)나 아래쪽 버튼 줄 중 하나는 있어야 고객이 팝업을 닫을 수 있어요.";
  if (p.form === "layer" && !(+p.width >= 120 && +p.width <= 1200)) return "PC 팝업 너비는 120~1200px 사이로 입력해 주세요.";
  return "";
}

/** 주소 끝의 / 와 ?·# 를 떼어 비교용으로 */
export function normPath(p: string): string {
  const s = p.trim().split(/[?#]/)[0].replace(/\/+$/, "");
  return s || "/";
}

const fileName = (url: string) => decodeURIComponent(url.split("/").pop() || "이미지");

/** 입력값 → DB 컬럼 */
export function popupColumns(p: PopupForm) {
  const layer = p.form === "layer";
  return {
    title: p.title.trim(),
    starts_at: new Date(at(p.sd, p.st)!).toISOString(),
    ends_at: p.noEnd ? null : new Date(at(p.ed, p.et)!).toISOString(),
    image_url: p.img!.url,
    image_mobile_url: p.imgMo?.url ?? null,
    link_url: p.link.trim() || null,
    link_new_tab: p.blank,
    show_pc: p.pc,
    show_mobile: p.mo,
    page_kind: p.page,
    page_path: p.page === "path" ? normPath(p.path) : null,
    class_id: p.page === "course" ? p.courseId : null,
    audience: p.who,
    form: p.form,
    pc_position: p.pos,
    pc_width: layer ? Math.round(+p.width) : Math.max(120, Math.min(1200, Math.round(+p.width) || 320)),
    show_footer: p.foot,
    close_button: p.close,
    priority: p.prio ? +p.prio : null,
    enabled: p.on,
    updated_at: new Date().toISOString(),
  };
}

/** DB 행 → 입력값 */
export function popupForm(r: PopupRow): PopupForm {
  const s = kstParts(Date.parse(r.starts_at));
  const e = r.ends_at ? kstParts(Date.parse(r.ends_at)) : kstParts(Date.parse(r.starts_at) + 7 * 86400000);
  return {
    id: r.id,
    title: r.title,
    sd: s.ymd,
    st: s.hm,
    ed: e.ymd,
    et: e.hm,
    noEnd: !r.ends_at,
    prio: r.priority ? String(r.priority) : "",
    pc: r.show_pc,
    mo: r.show_mobile,
    page: r.page_kind,
    path: r.page_path ?? "",
    courseId: r.class_id,
    who: r.audience,
    form: r.form,
    foot: r.show_footer,
    close: r.close_button,
    pos: r.pc_position,
    img: { url: r.image_url, name: fileName(r.image_url) },
    imgMo: r.image_mobile_url ? { url: r.image_mobile_url, name: fileName(r.image_mobile_url) } : null,
    link: r.link_url ?? "",
    blank: r.link_new_tab,
    width: String(r.pc_width),
    on: r.enabled,
  };
}

/** 고객 화면 정렬 — 우선순위 숫자 작은 것 먼저(없으면 뒤), 같으면 먼저 등록한 것 */
export function byPriority(a: Pick<PopupRow, "priority" | "created_at">, b: Pick<PopupRow, "priority" | "created_at">) {
  const pa = a.priority ?? 1000;
  const pb = b.priority ?? 1000;
  return pa - pb || Date.parse(a.created_at) - Date.parse(b.created_at);
}
