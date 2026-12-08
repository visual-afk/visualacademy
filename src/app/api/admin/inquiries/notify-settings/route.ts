import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { getAdmin } from "@/lib/auth";
import { getSetting, INQUIRY_NOTIFY_DEFAULT, INQUIRY_NOTIFY_KEY, putSetting, type InquiryNotify } from "@/lib/settings";

/** GET /api/admin/inquiries/notify-settings — 새 문의 알림 설정 */
export async function GET() {
  const denied = await guardAdmin();
  if (denied) return denied;
  return NextResponse.json(await getSetting(INQUIRY_NOTIFY_KEY, INQUIRY_NOTIFY_DEFAULT));
}

/** PUT /api/admin/inquiries/notify-settings { email, emails, kakao, phone } */
export async function PUT(request: NextRequest) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const b = (await request.json().catch(() => null)) as Partial<InquiryNotify> | null;
  if (!b) return bad("요청 형식이 올바르지 않아요");
  const emails = String(b.emails ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (emails.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) return bad("이메일 주소를 확인해 주세요");
  const phone = String(b.phone ?? "").trim();
  if (phone && !/^[0-9-+\s]{9,20}$/.test(phone)) return bad("연락처를 확인해 주세요");
  if (b.kakao && !phone) return bad("알림톡을 받을 연락처를 먼저 입력해 주세요");
  const value: InquiryNotify = { email: !!b.email, emails: emails.join(", "), kakao: !!b.kakao, phone };
  try {
    await putSetting(INQUIRY_NOTIFY_KEY, value, (await getAdmin())?.name);
  } catch (e) {
    return bad(`저장하지 못했어요: ${(e as Error).message}`, 500);
  }
  return NextResponse.json(value);
}
