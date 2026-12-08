import "server-only";
import { COMPANY } from "@/data/site";
import { getAdminSupabase } from "./supabase/admin";

/*
 * 카카오톡 채널(비주얼아카데미) 친구 여부 — 카카오 로그인 때 talk/channels 로 확인해 profiles.kakao_channel 에 둔다.
 * plusfriends 동의 항목이 켜져 있고(카카오 디벨로퍼스 → 동의항목 "카카오톡 채널 추가 상태 및 내역") 앱에 채널이 연결돼 있어야 답이 온다.
 * 그 전에는 null → 강의 화면이 채널 추가 버튼을 그냥 보여 준다. 알림톡 자체는 친구가 아니어도 전화번호로 간다.
 */

export type ChannelRelation = "ADDED" | "NONE" | "BLOCKED";

/** 로그인 직후 카카오 토큰으로 확인 — 동의 안 했거나 실패하면 null (모르는 상태로 둔다) */
export async function checkKakaoChannel(providerToken: string | null | undefined): Promise<ChannelRelation | null> {
  if (!providerToken) return null;
  try {
    const q = encodeURIComponent(JSON.stringify([COMPANY.kakao]));
    const res = await fetch(`https://kapi.kakao.com/v2/api/talk/channels?channel_public_ids=${q}`, {
      headers: { Authorization: `Bearer ${providerToken}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const d = (await res.json()) as { channels?: { channel_public_id?: string; relation?: string }[] };
    const r = d.channels?.find((c) => c.channel_public_id === COMPANY.kakao)?.relation;
    return r === "ADDED" || r === "BLOCKED" ? r : "NONE";
  } catch {
    return null;
  }
}

export async function saveKakaoChannel(profileId: string, relation: ChannelRelation) {
  await getAdminSupabase().from("profiles").update({ kakao_channel: relation, kakao_channel_at: new Date().toISOString() }).eq("id", profileId);
}

/** 저장해 둔 친구 여부 (확인한 적 없거나 컬럼이 아직 없으면 null) */
export async function getKakaoChannel(profileId: string): Promise<ChannelRelation | null> {
  const { data, error } = await getAdminSupabase().from("profiles").select("kakao_channel").eq("id", profileId).maybeSingle();
  return error ? null : ((data?.kakao_channel as ChannelRelation | null) ?? null);
}
