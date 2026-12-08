import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { getClassById } from "@/lib/api";
import { sendWaitlistOpen } from "@/lib/waitlist";

/** POST /api/admin/alerts/:classId — 이 강의의 개설 알림 신청자 중 아직 안 받은 사람에게 알림톡 일괄 발송 */
export async function POST(request: NextRequest, { params }: RouteContext<"/api/admin/alerts/[classId]">) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const c = await getClassById(Number((await params).classId));
  if (!c) return bad("강의를 찾을 수 없어요", 404);
  if (!c.date) return bad("일정이 정해진 강의만 알릴 수 있어요. 강의 등록에서 수업 날짜를 먼저 넣어 주세요");
  if (c.draft) return bad("임시저장 상태인 강의예요. 공개한 뒤에 알려 주세요");
  const r = await sendWaitlistOpen({ id: c.id, slug: c.slug, name: c.name, date: c.sessions?.[0]?.date ?? c.date, time: c.time }, request.nextUrl.origin);
  if (r.notConfigured) return bad("알림톡 설정(템플릿·발신 키)이 없어 보내지 못했어요", 503);
  return NextResponse.json(r);
}
