import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { getAdmin } from "@/lib/auth";
import { MUST_DEFAULT, MUST_NOTICE_KEY, validateMust, type MustSettings } from "@/lib/mustNotice";
import { getMustNotice } from "@/lib/mustNoticeServer";
import { putSetting } from "@/lib/settings";

/** GET /api/admin/settings/must-notice — 필수 안내 */
export async function GET() {
  const denied = await guardAdmin();
  if (denied) return denied;
  return NextResponse.json(await getMustNotice());
}

/** PUT /api/admin/settings/must-notice { way, wayNote, prep, refundOffline, refundOnline } — 모든 강의 상세에 바로 반영 */
export async function PUT(request: NextRequest) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const b = (await request.json().catch(() => null)) as Partial<MustSettings> | null;
  if (!b) return bad("요청 형식이 올바르지 않아요");
  const value = Object.fromEntries(
    (Object.keys(MUST_DEFAULT) as (keyof MustSettings)[]).map((k) => [k, String(b[k] ?? "").trim()]),
  ) as MustSettings;
  const err = validateMust(value);
  if (err) return bad(err);
  try {
    await putSetting(MUST_NOTICE_KEY, value, (await getAdmin())?.name);
  } catch (e) {
    return bad(`저장하지 못했어요: ${(e as Error).message}`, 500);
  }
  return NextResponse.json(value);
}
