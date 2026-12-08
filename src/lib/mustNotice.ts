/*
 * 필수 안내(오시는 길 · 준비물 · 환불 규정 요약) — 관리자 '필수 안내'에서 고치고 site_settings('must_notice')에 저장한다.
 * 클래스 상세 '꼭 확인해 주세요'와 '고객 구매창 미리보기'가 같은 값을 읽는다 (서버·브라우저 공용 — 서버 전용 코드 금지).
 * 환불 규정 줄(환불 계산 기준)은 src/lib/classes.ts refundPolicy() 그대로 — 여기서 고치지 않는다.
 */
import { COMPANY } from "@/data/site";
import { getClassDetail, refundPolicy } from "./classes";
import type { AcademyClass } from "./types";

export type MustSettings = {
  /** 본원 강의에 나오는 주소 */
  way: string;
  /** 주소 아래 작은 안내 */
  wayNote: string;
  /** 공통 준비물 — 강의에 준비물을 적지 않았을 때 나온다 (비우면 기본 문구) */
  prep: string;
  /** '꼭 확인해 주세요' 환불 요약 */
  refundOffline: string;
  refundOnline: string;
};

export const MUST_NOTICE_KEY = "must_notice";
/** 상세 화면에서 강의 준비물·공통 준비물이 모두 비어 있을 때 나오는 문구 */
export const MUST_PREP_EMPTY = "준비물은 강의가 정해지면 이곳과 신청 완료 화면에 안내해요.";
export const MUST_DEFAULT: MustSettings = {
  way: COMPANY.address,
  wayNote: "강의 장소가 다르면 신청 후 문자로 따로 알려드려요.",
  prep: "",
  refundOffline: "강의 7일 전까지 100% · 6~4일 전 90% · 3~1일 전 50% 환불, 강의 당일은 환불이 안 돼요.",
  refundOnline: "영상을 보기 전에는 전액 환불, 시청한 뒤에는 환불이 안 돼요.",
};
export const MUST_LIMITS: Record<keyof MustSettings, number> = { way: 200, wayNote: 120, prep: 500, refundOffline: 300, refundOnline: 300 };

/** 저장 전 확인 — 문제가 없으면 빈 문자열 */
export function validateMust(s: MustSettings): string {
  if (!s.way.trim()) return "오시는 길을 입력해 주세요.";
  if (!s.refundOffline.trim() || !s.refundOnline.trim()) return "환불 규정 요약을 입력해 주세요.";
  for (const k of Object.keys(MUST_LIMITS) as (keyof MustSettings)[]) {
    if (s[k].length > MUST_LIMITS[k]) return `${MUST_LIMITS[k]}자 이내로 입력해 주세요.`;
  }
  return "";
}

/** 강의 종류별 환불 규정 줄 (src/lib/classes.ts 와 같은 값) */
export const mustRefundLines = (type: "offline" | "online") => refundPolicy({ type } as AcademyClass);

/** 본원 강의인지 (장소가 없거나 '본원'이 들어가면) */
export const atAcademy = (c: AcademyClass) => !c.place || c.place.includes("본원");
/** 이 강의에 나올 준비물 — 강의 등록에서 적은 준비물 › 공통 준비물 › 기본 문구(상세 미등록 강의의 기본값 포함) */
export const prepFor = (c: AcademyClass, s: MustSettings) =>
  c.detail?.prep?.trim() || s.prep.trim() || getClassDetail(c).prep?.trim() || MUST_PREP_EMPTY;

export type MustNotice = { label: string; body: string; note?: string }[];

/** 한 강의의 상세 화면 '꼭 확인해 주세요'와 같은 줄 */
export function mustNoticeFor(c: AcademyClass, s: MustSettings = MUST_DEFAULT): MustNotice {
  if (c.type === "online") {
    return [
      { label: "수강 방법", body: `결제하면 바로 마이페이지에서 수강할 수 있어요.${c.months ? ` 수강 기간은 결제일부터 ${c.months}개월이에요.` : ""}`, note: "온라인 강의는 오시는 길·준비물 대신 수강 방법이 나와요." },
      { label: "환불 규정", body: s.refundOnline },
    ];
  }
  return [
    { label: "오시는 길", body: atAcademy(c) ? s.way : c.place!, note: s.wayNote || undefined },
    { label: "준비물", body: prepFor(c, s) },
    { label: "환불 규정", body: s.refundOffline },
  ];
}
