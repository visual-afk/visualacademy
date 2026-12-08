/*
 * 필수 안내(오시는 길 · 준비물 · 환불 규정) — 지금 사이트가 실제로 보여 주는 값 (서버·브라우저 공용, 읽기 전용).
 * 관리자 '필수 안내'와 '고객 구매창 미리보기'가 함께 쓴다.
 *
 * 출처 (고치면 여기도 같이 고쳐야 한다 — 공용 저장소가 생기면 이 파일을 그걸로 바꾼다):
 *  - 오시는 길: src/data/site.ts COMPANY.address (클래스 상세 '꼭 확인해 주세요')
 *  - 준비물: 강의마다 getClassDetail(c).prep — 비어 있으면 상세 화면의 기본 문구
 *  - 환불 규정 요약: src/app/classes/[slug]/ClassDetailView.tsx REFUND_SUMMARY (클라이언트 파일이라 import 하지 않고 같은 글을 둔다)
 *  - 환불 규정 줄: src/lib/classes.ts refundPolicy()
 */
import { COMPANY } from "@/data/site";
import { getClassDetail, refundPolicy } from "./classes";
import type { AcademyClass } from "./types";

export const MUST_REFUND_SUMMARY = {
  offline: "강의 7일 전까지 100% · 6~4일 전 90% · 3~1일 전 50% 환불, 강의 당일은 환불이 안 돼요.",
  online: "영상을 보기 전에는 전액 환불, 시청한 뒤에는 환불이 안 돼요.",
};
/** 상세 화면에서 강의 준비물이 비어 있을 때 나오는 문구 */
export const MUST_PREP_EMPTY = "준비물은 강의가 정해지면 이곳과 신청 완료 화면에 안내해요.";
export const MUST_WAY_NOTE = "강의 장소가 다르면 신청 후 문자로 따로 알려드려요.";

/** 강의 종류별 환불 규정 줄 (src/lib/classes.ts 와 같은 값) */
export const mustRefundLines = (type: "offline" | "online") => refundPolicy({ type } as AcademyClass);

export const MUST_WAY = COMPANY.address;

export type MustNotice = { label: string; body: string; note?: string }[];

/** 한 강의의 상세 화면 '꼭 확인해 주세요'와 같은 세 줄 */
export function mustNoticeFor(c: AcademyClass): MustNotice {
  const online = c.type === "online";
  const refund = online ? MUST_REFUND_SUMMARY.online : MUST_REFUND_SUMMARY.offline;
  if (online) {
    return [
      { label: "수강 방법", body: `결제하면 바로 마이페이지에서 수강할 수 있어요.${c.months ? ` 수강 기간은 결제일부터 ${c.months}개월이에요.` : ""}`, note: "온라인 강의는 오시는 길·준비물 대신 수강 방법이 나와요." },
      { label: "환불 규정", body: refund },
    ];
  }
  const atAcademy = !c.place || c.place.includes("본원");
  return [
    { label: "오시는 길", body: atAcademy ? MUST_WAY : c.place!, note: MUST_WAY_NOTE },
    { label: "준비물", body: getClassDetail(c).prep || MUST_PREP_EMPTY },
    { label: "환불 규정", body: refund },
  ];
}
