import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getScoredSubmission, twokplanConfigured, type WsSource } from "@/lib/twokplan";
import { notifyWsScored } from "@/lib/wsNotify";

/**
 * POST /api/worksheets/scored — { source: "2000plan" | "autoceo", id }
 * 워크시트 채점 서버(worksheet-grader 두 워커의 src/lib/site.ts)가 채점을 끝내면 부른다 → 사이트 회원이면 알림톡.
 * 헤더 x-worksheet-secret = WORKSHEET_WEBHOOK_SECRET (채점 서버의 SITE_WEBHOOK_SECRET 과 같은 값). 내용은 믿지 않고 DB 에서 다시 읽는다.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.WORKSHEET_WEBHOOK_SECRET ?? "";
  const got = request.headers.get("x-worksheet-secret") ?? "";
  if (!secret || got.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(secret))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!twokplanConfigured()) return NextResponse.json({ ok: true, result: "not_configured" });
  const b = (await request.json().catch(() => null)) as { source?: string; id?: string } | null;
  const source = b?.source === "2000plan" || b?.source === "autoceo" ? (b.source as WsSource) : null;
  if (!source || typeof b?.id !== "string") return NextResponse.json({ error: "bad request" }, { status: 400 });
  const sub = await getScoredSubmission(source, b.id);
  if (!sub) return NextResponse.json({ ok: true, result: "not_scored" });
  return NextResponse.json({ ok: true, result: await notifyWsScored(sub, request.nextUrl.origin) });
}
