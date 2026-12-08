import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** POST /api/admin/member-groups { name } — 직접 그룹 만들기 · DELETE ?id= — 그룹 지우기(회원은 그대로, 묶음만 없어짐) */
export async function POST(request: NextRequest) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const b = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = (b?.name ?? "").trim();
  if (!name || name.length > 30) return bad("그룹 이름은 1~30자로 적어 주세요");
  const { data, error } = await getAdminSupabase().from("member_groups").insert({ name }).select("id, name").single();
  if (error) return bad(error.code === "23505" ? "같은 이름의 그룹이 있어요" : `만들지 못했어요: ${error.message}`, error.code === "23505" ? 409 : 500);
  return NextResponse.json({ group: data });
}

export async function DELETE(request: NextRequest) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const id = Number(request.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) return bad("그룹을 골라 주세요");
  const { error } = await getAdminSupabase().from("member_groups").delete().eq("id", id);
  if (error) return bad(`지우지 못했어요: ${error.message}`, 500);
  return NextResponse.json({ ok: true });
}
