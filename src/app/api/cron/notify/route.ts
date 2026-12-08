import { NextResponse, type NextRequest } from "next/server";
import { daysLeft, expiryLabel, untilLabel } from "@/lib/expiry";
import { fullDate } from "@/lib/format";
import { behindStage, idleDays, idleStage, startStage, wsPendingStage, type LearnerInput } from "@/lib/learning";
import type { LessonProgress } from "@/lib/lessons";
import { notifyHq, notifyOnce } from "@/lib/notify";
import { expireUnpaidOrders } from "@/lib/orders";
import { courseLink, nudgeBudget } from "@/lib/nudges";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getMustNotice } from "@/lib/mustNoticeServer";
import { recentSiteScored, twokplanConfigured } from "@/lib/twokplan";
import { notifyWsScored } from "@/lib/wsNotify";

/*
 * GET /api/cron/notify — Vercel Cron 이 매일 09:00 KST 에 부른다 (vercel.json).
 * ① 개강 3일 전 준비물·오시는 길 ② 온라인 수강 만료 30일 전 안내
 * ③ 온라인 강의 넛지 — 기한 임박 저진도 > 워크시트만 남음 > 결제 후 안 틂 > 무활동 순으로 하루 한 통 (규칙 lib/learning.ts, 제한 lib/nudges.ts)
 * ④ 기한이 어제 끝난 사람 (완강 못 함)
 * ⑤ 워크시트 채점 결과 알림톡 — 채점 서버 웹훅을 놓친 것 (최근 2일)
 * ⓪ 입금 기한이 지난 가상계좌 주문 — 입금됐으면 수강확정, 아니면 취소해 자리 반환 (토스 웹훅이 안 온 경우 대비)
 * notifyOnce 라 여러 번 돌아도 한 번만 나간다. 템플릿 ID 가 아직 없으면 조용히 건너뛴다.
 */
const kstDate = (offsetDays: number) => new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400 * 1000).toISOString().slice(0, 10);

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = getAdminSupabase();
  const result = { d3: 0, expire30: 0, idle: 0, behind: 0, start: 0, wsPending: 0, expired: 0, wsScored: 0, vbankConfirmed: 0, vbankCancelled: 0, vbankFailed: [] as string[] };

  // ⓪ 입금 기한 지난 가상계좌 — 개강 3일 전 안내보다 먼저 (그 사이 입금 확인된 사람도 안내 받게)
  try {
    const v = await expireUnpaidOrders();
    Object.assign(result, { vbankConfirmed: v.confirmed, vbankCancelled: v.cancelled, vbankFailed: v.failed });
    if (v.cancelled || v.failed.length) {
      await notifyHq(`🧾 입금 기한 만료 정리 · 취소 ${v.cancelled}건${v.confirmed ? ` · 입금 확인 ${v.confirmed}건` : ""}${v.failed.length ? ` · 실패 ${v.failed.join(", ")}` : ""}`);
    }
  } catch (e) {
    console.error("vbank expire step failed", (e as Error).message);
  }

  // ① 개강 3일 전
  const d3 = kstDate(3);
  //   날짜를 골라 수강한 주문(session_date)은 고른 날짜 기준, 나머지는 강의 개강일(classes.date) 기준
  type D3Class = { id: number; name: string; time: string | null; place: string | null; detail: unknown };
  type D3Order = { id: string; class_id: number; applicant: { name?: string; phone?: string } | null; session_date: string | null };
  const { data: startClasses } = await db.from("classes").select("id, name, time, place").eq("date", d3).neq("type", "online");
  const startIds = (startClasses ?? []).map((c) => c.id as number);
  const [{ data: byStart }, { data: bySession }] = await Promise.all([
    startIds.length
      ? db.from("orders").select("id, class_id, applicant, session_date").in("class_id", startIds).eq("status", "수강확정").is("session_date", null)
      : Promise.resolve({ data: [] as D3Order[] }),
    db.from("orders").select("id, class_id, applicant, session_date").eq("session_date", d3).eq("status", "수강확정"),
  ]);
  const d3Orders = [...((byStart ?? []) as D3Order[]), ...((bySession ?? []) as D3Order[])];
  const d3ClassIds = [...new Set(d3Orders.map((o) => o.class_id))];
  const { data: d3Classes } = d3ClassIds.length
    ? await db.from("class_with_counts").select("id, name, time, place, detail").in("id", d3ClassIds)
    : { data: [] as D3Class[] };
  const clsById = new Map(((d3Classes ?? []) as D3Class[]).map((c) => [c.id, c]));
  const must = d3Orders.length ? await getMustNotice() : null;
  for (const o of d3Orders) {
    const c = clsById.get(o.class_id);
    if (!c) continue;
    const prep = (c.detail as { prep?: string } | null)?.prep?.trim() || must?.prep.trim() || "개강 안내 문자를 확인해주세요";
    const r = await notifyOnce("d-3", o.id, o.applicant?.phone, {
      "#{이름}": o.applicant?.name ?? "",
      "#{클래스명}": c.name,
      "#{일정}": `${fullDate(d3)} ${c.time?.split("~")[0] ?? ""}`.trim(),
      "#{장소}": c.place ?? "",
      "#{준비물}": prep.split("\n")[0],
    });
    if (r.sent) result.d3++;
  }

  // ② 수강 만료 30일 전 (KST 그날 하루 안에 만료되는 수강권)
  const day = kstDate(30);
  const from = new Date(`${day}T00:00:00+09:00`).toISOString();
  const to = new Date(`${day}T23:59:59.999+09:00`).toISOString();
  const { data: ens } = await db
    .from("enrollments")
    .select("id, expires_at, progress, profiles(name, phone), classes(name)")
    .gte("expires_at", from)
    .lte("expires_at", to);
  for (const e of (ens ?? []) as unknown as { id: string; expires_at: string; progress: number; profiles: { name: string | null; phone: string | null }; classes: { name: string } }[]) {
    // 진도가 낮은 사람은 ④ 저진도 안내가 같은 날 나간다
    if (e.progress < 50) continue;
    const r = await notifyOnce("expire-30", e.id, e.profiles?.phone, {
      "#{이름}": e.profiles?.name ?? "",
      "#{클래스명}": e.classes.name,
      "#{만료일}": day.replace(/-/g, "."),
    });
    if (r.sent) result.expire30++;
  }

  // ③ 온라인 강의 넛지 — 수강 중(만료 전·완강 전)인 수강권만.
  // 아임웹 이관 수강생은 예전 플랫폼에서 듣던 진도가 여기 없어 0%로 보이므로 진도 기준 알림(③·④)에서 뺀다
  const now = new Date();
  const { data: learners } = await db
    .from("enrollments")
    .select("id, class_id, expires_at, progress, created_at, last_watched_at, completed_at, lesson_progress, ws_done, profiles(name, phone), classes(name)")
    .neq("source", "imweb")
    .is("completed_at", null)
    .lt("progress", 100)
    .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`);
  type Learner = {
    id: string; class_id: number; expires_at: string | null; progress: number; created_at: string; last_watched_at: string | null; completed_at: string | null;
    lesson_progress: LessonProgress | null; ws_done: string[] | null;
    profiles: { name: string | null; phone: string | null } | null; classes: { name: string } | null;
  };
  const rows = (learners ?? []) as unknown as Learner[];
  const classIds = [...new Set(rows.map((r) => r.class_id))];
  const { data: vids } = classIds.length
    ? await db.from("class_videos").select("id, class_id, title, ws_source").in("class_id", classIds).order("sort_order")
    : { data: [] };
  /** 다음에 들을 강의 — 영상을 다 안 봤거나 워크시트를 안 낸 첫 강의 */
  const nextLesson = (r: Learner) =>
    (vids ?? []).find((v) => v.class_id === r.class_id && (!r.lesson_progress?.[v.id]?.done || (v.ws_source && !(r.ws_done ?? []).includes(v.id))))?.title ?? "";
  const newlyAtRisk: string[] = [];
  for (const r of rows) {
    const s: LearnerInput = { expiresAt: r.expires_at, lastWatchedAt: r.last_watched_at, startedAt: r.created_at, progress: r.progress, completedAt: r.completed_at };
    const base = { "#{이름}": r.profiles?.name ?? "", "#{클래스명}": r.classes?.name ?? "", "#{링크}": courseLink(request.nextUrl.origin, r.class_id) };
    // 본사에는 그날 새로 위험해진 사람만 한 번 알린다
    if (idleDays(s, now) === 14 || (daysLeft(r.expires_at, now) === 7 && r.progress < 80)) newlyAtRisk.push(`${r.profiles?.name ?? "이름 없음"}(${r.classes?.name ?? ""} ${r.progress}%)`);

    const budget = await nudgeBudget(r.id);
    if (budget.sentToday) continue;

    const behind = behindStage(s, now);
    if (behind) {
      // 기한을 바꾸면(연장) 새 기한 기준으로 다시 보낼 수 있게 만료일을 ref 에 넣는다
      const res = await notifyOnce("behind", `${r.id}:${r.expires_at?.slice(0, 10)}:${behind.days}`, r.profiles?.phone, {
        ...base,
        "#{만료일}": expiryLabel(r.expires_at),
        "#{진도}": `${r.progress}%`,
      });
      if (res.sent) result.behind++;
      continue; // 기한이 급한 사람에겐 다른 독려를 섞지 않는다
    }
    if (budget.pushLeft <= 0) continue;

    // 영상은 다 봤는데 워크시트를 안 낸 첫 강의
    const wsLesson = (vids ?? []).find((v) => v.class_id === r.class_id && v.ws_source && r.lesson_progress?.[v.id]?.done && !(r.ws_done ?? []).includes(v.id));
    const wsStage = wsLesson ? wsPendingStage(s, now) : null;
    if (wsLesson && wsStage) {
      const res = await notifyOnce("ws-pending", `${r.id}:${wsLesson.id}:${wsStage}`, r.profiles?.phone, { ...base, "#{강의명}": wsLesson.title });
      if (res.sent) { result.wsPending++; continue; }
    }
    const start = startStage(s, now);
    if (start) {
      const res = await notifyOnce("start", `${r.id}:start:${start}`, r.profiles?.phone, { ...base, "#{만료일}": untilLabel(r.expires_at) });
      if (res.sent) { result.start++; continue; }
    }
    const stage = idleStage(s, now);
    if (stage) {
      // 다시 보면 마지막 시청일이 바뀌어 단계가 처음부터 다시 센다
      const res = await notifyOnce("idle", `${r.id}:${(r.last_watched_at ?? r.created_at).slice(0, 10)}:${stage}`, r.profiles?.phone, {
        ...base,
        "#{다음강의}": nextLesson(r),
      });
      if (res.sent) result.idle++;
    }
  }
  if (newlyAtRisk.length) {
    await notifyHq(`[아카데미 온라인] 오늘 챙겨야 할 수강생 ${newlyAtRisk.length}명 — 14일째 안 봄 · 만료 7일 전 진도 80% 미만\n${newlyAtRisk.slice(0, 20).join(", ")}${newlyAtRisk.length > 20 ? " 외" : ""}`);
  }

  // ④ 기한이 어제 끝났는데 완강 못 한 사람 — 연장은 카카오 채널로 문의 (만료일이 바뀌면 다시)
  const y = kstDate(-1);
  const { data: ended } = await db
    .from("enrollments")
    .select("id, expires_at, progress, profiles(name, phone), classes(name)")
    .neq("source", "imweb")
    .is("completed_at", null)
    .lt("progress", 100)
    .gte("expires_at", new Date(`${y}T00:00:00+09:00`).toISOString())
    .lte("expires_at", new Date(`${y}T23:59:59.999+09:00`).toISOString());
  for (const e of (ended ?? []) as unknown as { id: string; expires_at: string; progress: number; profiles: { name: string | null; phone: string | null } | null; classes: { name: string } | null }[]) {
    const res = await notifyOnce("expired", `${e.id}:${e.expires_at.slice(0, 10)}`, e.profiles?.phone, {
      "#{이름}": e.profiles?.name ?? "",
      "#{클래스명}": e.classes?.name ?? "",
      "#{만료일}": expiryLabel(e.expires_at),
      "#{진도}": `${e.progress}%`,
    });
    if (res.sent) result.expired++;
  }

  // ⑤ 워크시트 채점 결과 — 보통은 채점 서버가 바로 알려 준다(/api/worksheets/scored). 놓친 것만 여기서 (notifyOnce 라 중복 없음)
  if (twokplanConfigured()) {
    try {
      for (const sub of await recentSiteScored(new Date(Date.now() - 2 * 86400 * 1000).toISOString())) {
        if ((await notifyWsScored(sub, request.nextUrl.origin)) === "sent") result.wsScored++;
      }
    } catch (e) {
      console.error("ws-scored step failed", (e as Error).message);
    }
  }

  return NextResponse.json({ ok: true, ...result });
}
