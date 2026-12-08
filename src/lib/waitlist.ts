/* 개설 알림 발송 — 강의를 일정 확정으로 공개할 때(자동)와 관리자 '개설 알림' 화면의 [알림 보내기](수동)가 같이 쓴다. 서버 전용 */
import { fullDate } from "./format";
import { notifyOnce } from "./notify";
import { readAll } from "./readAll";
import { getAdminSupabase } from "./supabase/admin";

/** 아직 안 보낸 신청자에게 알림톡 — 보낸 사람은 notified_at 을 찍는다. 한 사람에게 한 번만 (notifyOnce) */
export async function sendWaitlistOpen(c: { id: number; slug: string; name: string; date: string; time: string | null }, origin: string) {
  const db = getAdminSupabase();
  // 다 읽은 다음에 보낸다 (보내면서 notified_at 이 바뀌므로 읽는 도중에 목록이 줄지 않게)
  const alerts = await readAll<{ id: string; phone: string }>(
    (from, to) => db.from("waitlist_alerts").select("id, phone").eq("class_id", c.id).is("notified_at", null).order("id").range(from, to),
    "개설 알림",
  );
  const link = `${origin}/classes/${c.slug}`;
  let sent = 0;
  let failed = 0;
  let notConfigured = false;
  for (const a of alerts) {
    const r = await notifyOnce("waitlist-open", a.id, a.phone, {
      "#{클래스명}": c.name,
      "#{일정}": `${fullDate(c.date)} ${c.time?.split("~")[0] ?? ""}`.trim(),
      "#{링크}": link,
    });
    // 예전에 이미 보낸 기록이 있으면(already_sent) 보낸 것으로 본다
    if (r.sent || r.reason === "already_sent") {
      if (r.sent) sent++;
      await db.from("waitlist_alerts").update({ notified_at: new Date().toISOString() }).eq("id", a.id);
    } else {
      failed++;
      if (r.reason === "not_configured") notConfigured = true;
    }
  }
  return { sent, failed, total: alerts.length, notConfigured };
}
