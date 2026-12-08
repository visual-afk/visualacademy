// 첨삭 실행 로직 (cron이 호출). pending 제출을 찾아 파트 모듈로 채점·발송한다.
import type { Env, Submission } from './types';
import {
  getPendingSubmissions,
  getUnsentScored,
  getErroredSubmissions,
  claimSubmission,
  requeueSubmission,
  retryCountOf,
  markScored,
  markError,
  markEmailFailed,
  clearEmailError,
  saveEmailHtml,
} from './supabase';
import { getPart } from '../parts/registry';
import { grade } from './claude';
import { sendEmail } from './resend';
import { notifySite } from './site';

// 자동 재큐잉 상한. 이만큼 해도 계속 실패하면 진짜 문제이므로 error로 남겨 둔다.
const MAX_AUTO_REQUEUE = 3;

// pending 제출 일괄 처리 (cron). 각 건을 claim 후 채점.
export async function processPendingBatch(env: Env, limit = 3): Promise<number> {
  // 3분 넘게 처리 중인(끊긴) 작업은 재시도 대상으로 본다.
  const staleCutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();
  const rows = await getPendingSubmissions(env, limit, staleCutoff);
  let processed = 0;
  for (const sub of rows) {
    const claimed = await claimSubmission(env, sub.id, staleCutoff);
    if (!claimed) continue; // 다른 cron이 이미 가져감
    try {
      await gradeOne(env, sub);
      processed++;
    } catch (err) {
      console.error('첨삭 실패', sub.id, err);
      await markError(env, sub.id, String((err as Error)?.message ?? err));
    }
  }
  // 메일만 못 나간 건, 채점이 실패해 멈춰 있는 건도 같이 털어준다.
  await retryUnsentEmails(env);
  await requeueTransientErrors(env);
  return processed;
}

// 채점·저장은 끝났는데 메일만 못 나간 건을 재채점 없이 발송만 재시도한다.
// (Claude를 다시 부르지 않으므로 비용도, 중복 채점도 없다)
export async function retryUnsentEmails(env: Env, limit = 3): Promise<number> {
  const rows = await getUnsentScored(env, limit);
  let sent = 0;
  for (const sub of rows) {
    if (!sub.email_html) continue;
    try {
      // 제목은 저장돼 있지 않아 파트 모듈로 다시 만든다(본문은 저장본 재사용).
      // 단 buildEmail은 렌더 로직이라 터질 수 있고, 그걸 여기서 막지 않으면
      // 본문이 멀쩡히 저장돼 있는데도 재발송이 영영 성공하지 못한다.
      let subject = `[오토사장반] 파트${sub.part_number} 첨삭 결과`;
      try {
        const built = getPart(sub.part_number)?.buildEmail(sub.data, sub.feedback).subject;
        if (built) subject = built;
      } catch (err) {
        console.warn('재발송 제목 생성 실패 — 기본 제목 사용', sub.id, err);
      }
      await sendEmail(env, { to: sub.email, subject, html: sub.email_html });
      await clearEmailError(env, sub.id);
      sent++;
    } catch (err) {
      if ((err as { permanent?: boolean })?.permanent === true) {
        console.error('메일 재발송 영구 실패 — 재시도 중단(주소 확인 필요)', sub.id, err);
        await markEmailFailed(env, sub.id, String((err as Error)?.message ?? err), true);
      } else {
        console.error('메일 재발송 실패(다음 cron에서 다시 시도)', sub.id, err);
      }
    }
  }
  return sent;
}

// 첨삭이 실패해 status=error로 멈춘 건을 제한된 횟수만큼 되살린다.
// 이게 없어서 Claude 524 한 번에 제출이 며칠씩 방치됐다.
export async function requeueTransientErrors(env: Env, limit = 5): Promise<number> {
  const rows = await getErroredSubmissions(env, limit);
  let requeued = 0;
  for (const row of rows) {
    const count = retryCountOf(row.error_msg);
    if (count >= MAX_AUTO_REQUEUE) continue; // 계속 실패하는 건 — 사람이 봐야 한다
    await requeueSubmission(env, row.id, count + 1);
    requeued++;
  }
  return requeued;
}

// 단일 제출 채점 + 이메일 발송
export async function gradeOne(env: Env, sub: Submission): Promise<void> {
  const mod = getPart(sub.part_number);
  if (!mod) throw new Error(`지원하지 않는 파트: ${sub.part_number}`);

  const feedback = await grade(env, {
    systemText: mod.systemText(),
    tool: mod.tool,
    userContent: mod.userContent(sub.data),
  });

  // 채점 결과부터 저장한다. 예전엔 buildEmail을 먼저 돌려서, 렌더가 한 번 터지면
  // feedback까지 통째로 날아가고 그 행은 영영 복구되지 않았다.
  await markScored(env, sub.id, { feedback, email_html: null });

  const { subject, html } = mod.buildEmail(sub.data, feedback);
  await saveEmailHtml(env, sub.id, html); // 재발송이 이 본문을 재사용한다
  await notifySite(env, 'autoceo', sub.id);

  // 발송 실패는 여기서 삼킨다. 예외를 위로 던지면 markError가 status를 scored → error로
  // 덮고, cron은 pending만 집으므로 영원히 재시도되지 않는다.
  try {
    await sendEmail(env, { to: sub.email, subject, html });
  } catch (err) {
    const permanent = (err as { permanent?: boolean })?.permanent === true;
    console.error(permanent ? '메일 발송 영구 실패(주소 확인 필요)' : '메일 발송 실패(재시도 대기)', sub.id, err);
    await markEmailFailed(env, sub.id, String((err as Error)?.message ?? err), permanent);
  }
}
