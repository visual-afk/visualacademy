import "server-only";
import { readAll } from "./readAll";
import { getAdminSupabase } from "./supabase/admin";
import { serviceRoleConfigured } from "./supabase/env";

/** 관리자 왼쪽 메뉴 빨간 숫자 — 담당자가 처리할 게 남은 건수 (0 이면 안 보임) */
export type NavBadges = { orders: number; claims: number; inquiries: number };

type WaitRow = { ops: Record<string, unknown> | null; classes: { type: string } | null };

/**
 * 수강 관리: 온라인 '신청완료' 안 누른 건 + 오프라인 입금시트·안내 발송 체크가 덜 된 건 (둘 다 수강확정)
 * 환불·취소: 취소신청 · 문의: 답변 완료가 아닌 문의
 */
export async function getNavBadges(): Promise<NavBadges> {
  const zero = { orders: 0, claims: 0, inquiries: 0 };
  if (!serviceRoleConfigured()) return zero;
  try {
    const db = getAdminSupabase();
    const [wait, claims, asks] = await Promise.all([
      readAll<WaitRow>((from, to) => db.from("orders").select("ops, classes(type)").eq("status", "수강확정").order("id").range(from, to), "수강확정"),
      db.from("orders").select("id", { count: "exact", head: true }).eq("status", "취소신청"),
      db.from("inquiries").select("id", { count: "exact", head: true }).neq("status", "done"),
    ]);
    return { orders: wait.filter(needsHand).length, claims: claims.count ?? 0, inquiries: asks.count ?? 0 };
  } catch {
    return zero;
  }
}

/** 수강확정 주문 중 담당자 손이 남은 건 — 온라인은 신청완료, 오프라인은 입금시트·안내 발송 */
export function needsHand(o: WaitRow): boolean {
  if (o.classes?.type === "online") return true;
  return !o.ops?.sheet_done || !o.ops?.notice_sent;
}
