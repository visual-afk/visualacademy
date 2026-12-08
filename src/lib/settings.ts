/* 관리자 설정 key/value (site_settings 테이블) — 서버 전용 */
import { getAdminSupabase } from "./supabase/admin";
import { serviceRoleConfigured } from "./supabase/env";

/** 저장된 값이 없거나 DB 가 없으면 기본값 (기본값 위에 저장된 값을 덮어씀) */
export async function getSetting<T extends object>(key: string, fallback: T): Promise<T> {
  if (!serviceRoleConfigured()) return fallback;
  const { data } = await getAdminSupabase().from("site_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ? { ...fallback, ...(data.value as Partial<T>) } : fallback;
}

export async function putSetting(key: string, value: object, by?: string) {
  const { error } = await getAdminSupabase()
    .from("site_settings")
    .upsert({ key, value, updated_at: new Date().toISOString(), updated_by: by ?? null });
  if (error) throw new Error(error.message);
}

/** 새 문의 알림 설정 — 관리자 문의함 아래 '새 문의 알림 설정' */
export type InquiryNotify = { email: boolean; emails: string; kakao: boolean; phone: string };
export const INQUIRY_NOTIFY_KEY = "inquiry_notify";
export const INQUIRY_NOTIFY_DEFAULT: InquiryNotify = { email: true, emails: "khn@visualacademy.co.kr", kakao: false, phone: "" };
