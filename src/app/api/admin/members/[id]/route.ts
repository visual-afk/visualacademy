import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { getAdmin } from "@/lib/auth";
import { addPoints, pointBalance } from "@/lib/reviews";
import { getAdminSupabase } from "@/lib/supabase/admin";

/*
 * POST /api/admin/members/:profileId { action, ... } — 회원 관리
 *   points    { delta, reason }                        적립금 지급(+)·차감(-) — 사유 필수, 잔액보다 많이 차감 불가
 *   restrict  { login, apply, write, watch, reason, until }  이용 제한 저장 (모두 false 면 해제)
 *   memo      { memo }                                 관리자 메모
 *   group     { groupId, on }                          직접 그룹에 넣기·빼기
 */
type Body = {
  action?: string; delta?: number; reason?: string; memo?: string; groupId?: number; on?: boolean;
  login?: boolean; apply?: boolean; write?: boolean; watch?: boolean; until?: string | null;
};

export async function POST(request: NextRequest, { params }: RouteContext<"/api/admin/members/[id]">) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const id = (await params).id;
  const b = (await request.json().catch(() => null)) as Body | null;
  if (!b?.action) return bad("요청 형식이 올바르지 않아요");
  const db = getAdminSupabase();
  const { data: p } = await db.from("profiles").select("id").eq("id", id).maybeSingle();
  if (!p) return bad("회원을 찾을 수 없어요", 404);
  const by = (await getAdmin())?.name ?? "관리자";

  try {
    switch (b.action) {
      case "points": {
        const delta = Math.trunc(Number(b.delta));
        const reason = (b.reason ?? "").trim();
        if (!delta || Math.abs(delta) > 10_000_000) return bad("금액을 확인해 주세요");
        if (!reason) return bad("사유를 적어 주세요");
        const balance = await addPoints({ profileId: id, delta, reason: reason.slice(0, 100), actor: by });
        return NextResponse.json({ balance });
      }
      case "restrict": {
        const flags = { login: !!b.login, apply: !!b.apply, write: !!b.write, watch: !!b.watch };
        const any = Object.values(flags).some(Boolean);
        const until = b.until && /^\d{4}-\d{2}-\d{2}$/.test(b.until) ? b.until : null;
        const reason = (b.reason ?? "").trim().slice(0, 200);
        if (any && !reason) return bad("제한 사유를 적어 주세요");
        const row = { profile_id: id, ...flags, reason: any ? reason : null, until: any ? until : null, updated_at: new Date().toISOString(), updated_by: by };
        const { error } = await db.from("member_restrictions").upsert(row);
        if (error) throw new Error(error.message);
        await db.from("member_restriction_log").insert({ profile_id: id, after: row, actor: by });
        return NextResponse.json({ restriction: { ...flags, reason: row.reason ?? "", until: row.until } });
      }
      case "memo": {
        const { error } = await db.from("profiles").update({ admin_memo: String(b.memo ?? "").slice(0, 2000) || null }).eq("id", id);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }
      case "group": {
        if (!Number.isInteger(b.groupId)) return bad("그룹을 골라 주세요");
        const { error } = b.on
          ? await db.from("member_group_members").upsert({ group_id: b.groupId, profile_id: id, added_by: by })
          : await db.from("member_group_members").delete().eq("group_id", b.groupId!).eq("profile_id", id);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }
      default:
        return bad("알 수 없는 동작이에요");
    }
  } catch (e) {
    return bad((e as Error).message, 400);
  }
}

/** GET /api/admin/members/:profileId — 적립금 잔액·내역 (최근 20건) */
export async function GET(_: NextRequest, { params }: RouteContext<"/api/admin/members/[id]">) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const id = (await params).id;
  const { data } = await getAdminSupabase().from("point_ledger").select("delta, reason, actor, created_at").eq("profile_id", id).order("created_at", { ascending: false }).limit(20);
  return NextResponse.json({ balance: await pointBalance(id), history: data ?? [] });
}
