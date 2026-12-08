/* 고객·관리자 로그인 정보 조회 (서버 전용) */
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminGateEnabled, verifyAdminSession, type AdminSession } from "./adminSession";
import { getAdminSupabase } from "./supabase/admin";
import { serviceRoleConfigured, supabaseConfigured } from "./supabase/env";
import { getServerSupabase } from "./supabase/server";

export type Profile = {
  id: string;
  user_id: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  shop: string | null;
  /** 회원가입(약관 동의)을 마친 시각 — 없으면 /signup 으로 보낸다 */
  agreed_at: string | null;
};

/** 카카오 동의항목 이름·전화번호 (provider_token 으로 직접 조회) */
export type KakaoAccount = { name: string | null; phone: string | null };

/** +82 10-1234-5678 → 01012345678 */
const kakaoPhone = (v?: string) => (v ? v.replace(/^\+82\s*/, "0").replace(/\D/g, "") : null);

export async function fetchKakaoAccount(providerToken: string | null | undefined): Promise<KakaoAccount> {
  if (!providerToken) return { name: null, phone: null };
  try {
    const res = await fetch("https://kapi.kakao.com/v2/user/me", { headers: { Authorization: `Bearer ${providerToken}` }, cache: "no-store" });
    if (!res.ok) return { name: null, phone: null };
    const a = ((await res.json()) as { kakao_account?: { name?: string; phone_number?: string } }).kakao_account ?? {};
    const phone = kakaoPhone(a.phone_number);
    return { name: a.name ?? null, phone: phone && /^01\d{8,9}$/.test(phone) ? phone : null };
  } catch {
    return { name: null, phone: null };
  }
}

/** 로그인한 고객 (proxy 가 매 요청 토큰을 검증·갱신한다) */
export async function getUser(): Promise<User | null> {
  if (!supabaseConfigured()) return null;
  const { data } = await (await getServerSupabase()).auth.getUser();
  return data.user;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data } = await getAdminSupabase()
    .from("profiles")
    .select("id, user_id, name, phone, email, shop, agreed_at")
    .eq("user_id", userId)
    .maybeSingle();
  return data as Profile | null;
}

/** 카카오 로그인 직후 — 회원 행이 없으면 만든다. 휴대폰이 비어 있으면 호출한 쪽이 입력 화면으로 보낸다 */
export async function ensureProfile(user: User, kakao: KakaoAccount = { name: null, phone: null }): Promise<Profile> {
  const cols = "id, user_id, name, phone, email, shop, agreed_at";
  const db = getAdminSupabase();
  const existing = await getProfile(user.id);
  if (existing) {
    // 가입 전(약관 동의 전)이면 카카오 실명·휴대폰으로 덮어쓰고(닉네임이 이름으로 들어간 경우), 가입 후에는 빈 칸만 채운다
    const fresh = !existing.agreed_at;
    const name = (fresh ? kakao.name : null) ?? existing.name ?? kakao.name;
    const phone = (fresh ? kakao.phone : null) ?? existing.phone ?? kakao.phone;
    if (name !== existing.name || phone !== existing.phone) {
      const { data } = await db
        .from("profiles")
        .update({ phone, name, updated_at: new Date().toISOString() })
        .eq("id", existing.id)
        .select(cols)
        .single();
      // 옛 회원 연결은 카카오가 확인해 준 번호로만 — 직접 입력한 번호(existing.phone)로 잇으면 남의 수강권을 가져갈 수 있다
      await adoptMigratedProfile(existing.id, kakao.phone);
      return (data as Profile | null) ?? existing;
    }
    await adoptMigratedProfile(existing.id, kakao.phone);
    return existing;
  }
  const meta = user.user_metadata ?? {};
  const kakaoId = meta.provider_id ?? meta.sub ?? null;

  // 아임웹에서 옮겨 온 회원(아직 로그인 계정 없음)과 휴대폰이 같으면 그 회원에 연결한다 — 지난 수강·결제 내역이 이어진다
  if (kakao.phone) {
    const { data: migrated } = await db.from("profiles").select("id, email").is("user_id", null).eq("phone", kakao.phone).limit(1).maybeSingle();
    if (migrated) {
      const { data, error } = await db
        .from("profiles")
        .update({ user_id: user.id, kakao_id: kakaoId, email: migrated.email ?? user.email ?? null, updated_at: new Date().toISOString() })
        .eq("id", migrated.id)
        .select(cols)
        .single();
      if (!error && data) return data as Profile;
    }
  }

  const { data, error } = await db
    .from("profiles")
    .insert({
      user_id: user.id,
      name: kakao.name ?? meta.name ?? meta.full_name ?? meta.nickname ?? null,
      phone: kakao.phone,
      email: user.email ?? null,
      kakao_id: kakaoId,
    })
    .select(cols)
    .single();
  if (error) throw new Error(`회원 생성 실패: ${error.message}`);
  return data as Profile;
}

/**
 * 아임웹에서 옮겨 둔 회원(로그인 계정 없음)과 휴대폰이 같으면, 그 회원의 신청·수강권·알림 신청을 지금 계정으로 옮긴다.
 * 반드시 본인 확인된 번호(카카오 동의 휴대폰)로만 부른다 — 직접 입력한 번호로 부르면 남의 수강권·주문을 가져갈 수 있다.
 * 같은 강의 수강권이 이미 있으면 기한이 더 긴 쪽으로 맞추고, 옮겨 둔 회원 행은 남은 게 없을 때만 지운다.
 */
export async function adoptMigratedProfile(profileId: string, phone: string | null): Promise<number> {
  if (!phone) return 0;
  const db = getAdminSupabase();
  const { data: olds } = await db.from("profiles").select("id, email, shop").is("user_id", null).eq("phone", phone).neq("id", profileId);
  let moved = 0;
  for (const old of olds ?? []) {
    await db.from("orders").update({ profile_id: profileId }).eq("profile_id", old.id);
    await db.from("waitlist_alerts").update({ profile_id: profileId }).eq("profile_id", old.id);
    const { data: mine } = await db.from("enrollments").select("id, class_id, expires_at").eq("profile_id", profileId);
    const { data: theirs } = await db.from("enrollments").select("id, class_id, expires_at").eq("profile_id", old.id);
    let left = 0;
    for (const en of theirs ?? []) {
      const dup = (mine ?? []).find((m) => m.class_id === en.class_id);
      if (!dup) {
        const { error } = await db.from("enrollments").update({ profile_id: profileId }).eq("id", en.id);
        if (error) left++;
        else moved++;
        continue;
      }
      // 같은 강의가 이미 있으면 기한이 더 긴 쪽으로 (기한 없음 = 무제한)
      const longer = !dup.expires_at ? null : !en.expires_at ? en.expires_at : en.expires_at > dup.expires_at ? en.expires_at : dup.expires_at;
      if (longer !== dup.expires_at) {
        await db.from("enrollments").update({ expires_at: longer }).eq("id", dup.id);
        await db.from("enrollment_changes").insert({ enrollment_id: dup.id, kind: "change", prev_expires_at: dup.expires_at, new_expires_at: longer, reason: "아임웹 이관 수강권과 합침", actor: "회원 연결" });
      }
      left++;
    }
    const patch: Record<string, string> = {};
    if (old.email) patch.email = old.email;
    if (old.shop) patch.shop = old.shop;
    if (Object.keys(patch).length) {
      // 빈 칸만 채운다
      const { data: cur } = await db.from("profiles").select("email, shop").eq("id", profileId).single();
      const fill = Object.fromEntries(Object.entries(patch).filter(([k]) => !cur?.[k as "email" | "shop"]));
      if (Object.keys(fill).length) await db.from("profiles").update(fill).eq("id", profileId);
    }
    if (!left) await db.from("profiles").delete().eq("id", old.id);
  }
  return moved;
}

/** 카카오 계정이 관리자 허용 목록에 있는지 (미리 이메일로 등록해 둔 사람은 이때 user_id 를 연결) */
export async function findKakaoAdmin(user: User): Promise<{ name: string } | null> {
  if (!serviceRoleConfigured()) return null;
  const db = getAdminSupabase();
  const { data: byId } = await db.from("admins").select("name").eq("user_id", user.id).maybeSingle();
  if (byId) return byId;
  if (!user.email) return null;
  const { data: byEmail } = await db.from("admins").select("id, name").eq("email", user.email).is("user_id", null).maybeSingle();
  if (!byEmail) return null;
  await db.from("admins").update({ user_id: user.id }).eq("id", byEmail.id);
  return { name: byEmail.name };
}

/** 현재 관리자 세션. 게이트가 꺼져 있으면(목업 단계) 임시 관리자로 본다 */
export async function getAdmin(): Promise<AdminSession | null> {
  if (!adminGateEnabled()) return { sub: "dev", name: "개발 모드", via: "visual-auto", exp: Infinity };
  return verifyAdminSession((await cookies()).get(ADMIN_COOKIE)?.value);
}
