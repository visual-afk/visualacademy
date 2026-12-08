import "server-only";
import { notifyOnce } from "./notify";
import { courseLink } from "./nudges";
import { getAdminSupabase } from "./supabase/admin";
import { siteMemberProfile, type ScoredSubmission } from "./twokplan";

/*
 * 워크시트 AI 첨삭이 끝났을 때 알림톡 — 채점 서버가 /api/worksheets/scored 로 알려 주고, 놓친 건 매일 cron 이 다시 본다.
 * 사이트 회원(site_members)만 보낸다. 제출마다 한 번 (notifyOnce: ws-scored, "<source>:<submission id>").
 * 템플릿: KAKAO_TMPL_WS_SCORED — 변수 #{이름} #{클래스명} #{강의} #{링크}
 */
export async function notifyWsScored(sub: ScoredSubmission, origin: string): Promise<string> {
  const profileId = await siteMemberProfile(sub.email);
  if (!profileId) return "not_site_member";
  const db = getAdminSupabase();

  // 이 워크시트가 붙은 강의 영상 → 이 회원이 듣는 클래스
  let q = db.from("class_videos").select("class_id, title").eq("ws_source", sub.source).eq("ws_part", sub.part);
  if (sub.source === "2000plan") q = q.eq("ws_lecture", sub.lecture ?? 0);
  const { data: videos } = await q;
  const classIds = [...new Set((videos ?? []).map((v) => v.class_id as number))];
  if (!classIds.length) return "no_video";
  const [{ data: profile }, { data: enrollment }] = await Promise.all([
    db.from("profiles").select("name, phone").eq("id", profileId).maybeSingle(),
    db.from("enrollments").select("class_id, classes(name)").eq("profile_id", profileId).in("class_id", classIds).limit(1).maybeSingle(),
  ]);
  if (!enrollment) return "no_enrollment";
  const video = videos!.find((v) => v.class_id === enrollment.class_id);
  const r = await notifyOnce("ws-scored", `${sub.source}:${sub.id}`, profile?.phone, {
    "#{이름}": profile?.name ?? "",
    "#{클래스명}": (enrollment.classes as unknown as { name: string } | null)?.name ?? "",
    "#{강의}": video?.title ?? "",
    "#{링크}": courseLink(origin, enrollment.class_id),
  });
  return r.sent ? "sent" : (r.reason ?? "not_sent");
}
