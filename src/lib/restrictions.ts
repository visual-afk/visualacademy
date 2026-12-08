/* 회원 이용 제한 — 서버 전용. 관리자 회원 관리에서 저장하고 로그인·신청·작성·시청 네 곳에서 확인한다 */
import { getAdminSupabase } from "./supabase/admin";

export type RestrictKind = "login" | "apply" | "write" | "watch";
export type Restriction = { login: boolean; apply: boolean; write: boolean; watch: boolean; reason: string; until: string | null };
export const NO_RESTRICTION: Restriction = { login: false, apply: false, write: false, watch: false, reason: "", until: null };

const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

/** 지금 걸려 있는 제한 (해제 예정일이 지났으면 없음) */
export async function getRestriction(profileId: string): Promise<Restriction> {
  const { data } = await getAdminSupabase().from("member_restrictions").select("*").eq("profile_id", profileId).maybeSingle();
  if (!data) return NO_RESTRICTION;
  if (data.until && data.until < kstToday()) return NO_RESTRICTION;
  return { login: data.login, apply: data.apply, write: data.write, watch: data.watch, reason: data.reason ?? "", until: data.until };
}

export async function isRestricted(profileId: string, kind: RestrictKind): Promise<boolean> {
  return (await getRestriction(profileId))[kind];
}

/** 고객에게 보여 줄 안내 (사유는 보이지 않는다) */
export const RESTRICTED_MSG: Record<RestrictKind, string> = {
  login: "이용이 제한된 계정이에요. 카카오채널로 문의해 주세요.",
  apply: "지금은 수업을 신청할 수 없는 계정이에요. 카카오채널로 문의해 주세요.",
  write: "지금은 글을 남길 수 없는 계정이에요. 카카오채널로 문의해 주세요.",
  watch: "지금은 온라인 강의를 볼 수 없는 계정이에요. 카카오채널로 문의해 주세요.",
};
