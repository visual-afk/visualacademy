import { NextResponse, type NextRequest } from "next/server";
import { getProfile, getUser } from "@/lib/auth";
import { formatPhone } from "@/lib/format";
import { getAdminSupabase } from "@/lib/supabase/admin";

type Body = { name?: string; phone?: string; shop?: string; marketing?: boolean };

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * PATCH /api/me { name, phone, shop, marketing } — 마이페이지 '내 정보' 저장.
 * 바꾼 휴대폰 번호가 아임웹에서 옮겨 온 회원(로그인 계정 없음)의 번호면 막는다 —
 * 로그인할 때 같은 번호의 예전 수강 내역을 이 계정으로 옮기므로, 남의 번호로 내역을 가져가지 못하게.
 */
export async function PATCH(request: NextRequest) {
  const user = await getUser();
  if (!user) return bad("로그인이 필요해요", 401);
  const me = await getProfile(user.id);
  if (!me) return bad("회원 정보를 찾지 못했어요", 404);
  const b = (await request.json().catch(() => null)) as Body | null;
  if (!b) return bad("요청 형식이 올바르지 않아요");

  const name = String(b.name ?? "").trim();
  const phone = String(b.phone ?? "").replace(/\D/g, "");
  const shop = String(b.shop ?? "").trim();
  if (name.length < 2 || name.length > 20) return bad("이름을 2~20자로 입력해 주세요");
  if (!/^01\d{8,9}$/.test(phone)) return bad("휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678)");
  if (shop.length > 40) return bad("근무 매장은 40자 이내로 입력해 주세요");

  const db = getAdminSupabase();
  if (phone !== me.phone) {
    const { count } = await db.from("profiles").select("id", { count: "exact", head: true }).is("user_id", null).eq("phone", phone);
    if (count) return bad("이 번호로 등록된 예전 수강 내역이 있어요. 본인 번호가 맞다면 카카오채널로 알려주세요. 확인 후 연결해 드릴게요.", 409);
  }
  const { error } = await db
    .from("profiles")
    .update({ name, phone, shop: shop || null, marketing_opt_in: !!b.marketing, updated_at: new Date().toISOString() })
    .eq("id", me.id);
  if (error) return bad("저장하지 못했어요. 잠시 후 다시 시도해 주세요.", 500);
  return NextResponse.json({ name, phone: formatPhone(phone), shop, marketing: !!b.marketing });
}
