// 채점 실행 로직 (스케줄러/cron이 호출). pending 제출을 찾아 채점·발송한다.
import type { Env, User, Worksheet } from './types';
import {
  getWorksheet,
  getReferenceData,
  getPreviousSubmissions,
  getNextLecture,
  getCompletedLectureKeys,
  getGroup,
  getPendingSubmissions,
  getUnsentScored,
  getErroredSubmissions,
  requeueSubmission,
  retryCountOf,
  claimSubmission,
  markScored,
  markError,
  markEmailFailed,
  clearEmailError,
} from './supabase';

// 자동 재큐잉 상한. 이만큼 해도 계속 실패하면 진짜 문제이므로 error로 남겨 둔다.
const MAX_AUTO_REQUEUE = 3;
import { gradeSubmission } from './claude';
import { buildEmailHtml } from './email';
import { sendEmail } from './resend';
import { notifySite } from './site';

// 제목: lecture가 0이면 파트 단위 워크시트 → "파트N-0강"이 되지 않게 한다.
function buildSubject(part: number, lecture: number, score: number, maxScore: number): string {
  const label = lecture ? `파트${part}-${lecture}강` : `파트${part}`;
  return `[2000플랜] ${label} 채점 결과 (${score}/${maxScore}점)`;
}

// 채점·저장은 끝났는데 메일만 못 나간 건을 재채점 없이 발송만 재시도한다.
// (Claude를 다시 부르지 않으므로 비용도, 중복 채점도 없다)
export async function retryUnsentEmails(env: Env, limit = 3): Promise<number> {
  const rows = await getUnsentScored(env, limit);
  let sent = 0;
  for (const row of rows) {
    const user = row.users as User | undefined;
    if (!user || !row.email_html) continue;
    try {
      const worksheet = await getWorksheet(env, row.part, row.lecture);
      const subject = buildSubject(row.part, row.lecture, row.score ?? 0, worksheet?.max_score ?? 100);
      await sendEmail(env, { to: user.email, subject, html: row.email_html });
      await clearEmailError(env, row.id);
      sent++;
    } catch (err) {
      if ((err as { permanent?: boolean })?.permanent === true) {
        console.error('메일 재발송 영구 실패 — 재시도 중단(주소 확인 필요)', row.id, err);
        await markEmailFailed(env, row.id, String((err as Error)?.message ?? err), true);
      } else {
        console.error('메일 재발송 실패(다음 cron에서 다시 시도)', row.id, err);
      }
    }
  }
  return sent;
}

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
      const user = sub.users as User | undefined;
      if (!user) throw new Error('제출에 연결된 user 없음');
      const worksheet = await getWorksheet(env, sub.part, sub.lecture);
      if (!worksheet) throw new Error('worksheet 없음');
      const maxAttempts = Number(env.MAX_ATTEMPTS || '3');
      await gradeOne(env, sub.id, user, worksheet, sub.answers, sub.attempt, maxAttempts);
      processed++;
    } catch (err) {
      console.error('채점 실패', sub.id, err);
      await markError(env, sub.id, String((err as Error)?.message ?? err));
    }
  }
  // 지난 회차에 메일만 실패한 건, 채점이 실패해 멈춰 있는 건도 같이 털어준다.
  await retryUnsentEmails(env);
  await requeueTransientErrors(env);
  return processed;
}

// 채점이 실패해 status=error로 멈춘 건을 제한된 횟수만큼 되살린다.
// 이게 없어서 Claude 524 한 번에 학생 제출이 며칠씩 방치됐다.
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
export async function gradeOne(
  env: Env,
  submissionId: string,
  user: User,
  worksheet: Worksheet,
  answers: Record<string, string>,
  attempt: number,
  maxAttempts: number,
): Promise<void> {
  const [ref, previous, nextLec] = await Promise.all([
    getReferenceData(env),
    getPreviousSubmissions(env, user.id, worksheet.part, worksheet.lecture),
    getNextLecture(env, worksheet.part, worksheet.lecture),
  ]);

  const feedback = await gradeSubmission(env, worksheet, ref, answers, previous);

  if (!feedback.next_worksheet_preview && nextLec)
    feedback.next_worksheet_preview = {
      questions: [`${nextLec.title} 관련 질문이 이어집니다.`],
    };

  // 2000클럽 진행수. 재제출이면 이 강의가 이미 집합에 있으므로 add로 중복이 흡수된다.
  // (예전엔 무조건 +1이라 재제출할 때마다 진행수가 부풀려졌다)
  const clubTotal = Number(env.CLUB_REQUIRED_LECTURES || '8');
  const completed = await getCompletedLectureKeys(env, user.id);
  completed.add(`${worksheet.part}-${worksheet.lecture}`);
  const clubDone = completed.size;

  const html = buildEmailHtml({
    user,
    worksheet,
    attempt,
    feedback,
    clubDone: Math.min(clubDone, clubTotal),
    clubTotal,
    remainingAttempts: Math.max(0, maxAttempts - attempt),
  });

  // 채점 결과부터 저장한다 — 여기까지 오면 학생의 답변과 피드백은 절대 잃지 않는다.
  await markScored(env, submissionId, { score: feedback.total_score, feedback, email_html: html });
  await notifySite(env, '2000plan', submissionId);

  // 발송 실패는 여기서 삼킨다. 예외를 위로 던지면 호출부의 markError가 status를
  // scored → error로 덮고, cron은 pending만 집으므로 영원히 재시도되지 않았다.
  // 대신 error_msg만 남겨 두면 retryUnsentEmails가 다음 분에 발송만 다시 한다.
  const subject = buildSubject(
    worksheet.part,
    worksheet.lecture,
    feedback.total_score,
    worksheet.max_score,
  );
  try {
    await sendEmail(env, { to: user.email, subject, html });
  } catch (err) {
    const permanent = (err as { permanent?: boolean })?.permanent === true;
    console.error(permanent ? '메일 발송 영구 실패(주소 확인 필요)' : '메일 발송 실패(재시도 대기)', submissionId, err);
    await markEmailFailed(env, submissionId, String((err as Error)?.message ?? err), permanent);
    return;
  }

  // 원장 사본은 부가 기능 — 실패해도 학생 메일은 이미 나갔으므로 로그만 남긴다.
  if (user.group_id && user.type === 'team_member') {
    try {
      const group = await getGroup(env, user.group_id);
      if (group?.admin_email && group.admin_email !== user.email) {
        const unit = worksheet.lecture ? `파트${worksheet.part}-${worksheet.lecture}강` : `파트${worksheet.part}`;
        await sendEmail(env, {
          to: group.admin_email,
          subject: `[원장용 사본] ${user.name}님 — ${unit} (${feedback.total_score}점)`,
          html,
        });
      }
    } catch (err) {
      console.error('원장 사본 발송 실패(학생 발송은 성공)', submissionId, err);
    }
  }
}
