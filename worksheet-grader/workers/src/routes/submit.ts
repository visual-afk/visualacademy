// POST /submit — 제출을 pending으로 저장하고 즉시 응답. 채점은 cron 스케줄러가 처리(lib/grade.ts).
import type { Context } from 'hono';
import type { Env, Submission } from '../lib/types';
import {
  getUserByEmail,
  countAttempts,
  nextAttemptNo,
  getWorksheet,
  insertSubmission,
} from '../lib/supabase';

export async function submit(c: Context<{ Bindings: Env }>) {
  const body = await c.req.json().catch(() => null);
  if (!body?.email || body.part == null || !body.answers)
    return c.json({ success: false, message: 'email, part, answers가 필요합니다.' }, 400);

  const email = String(body.email).trim();
  const part = Number(body.part);
  const lecture = body.lecture != null ? Number(body.lecture) : 0;
  const answers = body.answers as Record<string, string>;

  const user = await getUserByEmail(c.env, email);
  if (!user) return c.json({ success: false, message: '등록된 이메일이 아닙니다.' }, 403);
  if (new Date(user.expires_at).getTime() < Date.now())
    return c.json({ success: false, message: '수강 기간이 만료되었습니다.' }, 403);

  const maxAttempts = Number(c.env.MAX_ATTEMPTS || '3');
  const prevCount = await countAttempts(c.env, user.id, part, lecture);
  if (prevCount >= maxAttempts)
    return c.json({ success: false, message: `최대 ${maxAttempts}회까지 제출 가능합니다.` }, 409);

  const worksheet = await getWorksheet(c.env, part, lecture);
  if (!worksheet) return c.json({ success: false, message: '아직 준비되지 않은 강의입니다.' }, 404);

  // 최소 글자수 검증
  for (const q of worksheet.questions) {
    const a = (answers[q.key] ?? '').trim();
    if (!a) return c.json({ success: false, message: '모든 문항을 작성해 주세요.' }, 400);
    if (q.min_len && a.length < q.min_len)
      return c.json(
        { success: false, message: `'${q.q.slice(0, 12)}…' 답변을 ${q.min_len}자 이상 작성해 주세요.` },
        400,
      );
  }

  // 제한 체크는 error 제외(prevCount), 회차 번호는 error 포함 최대값+1 —
  // (user_id, part, lecture, attempt)에 unique 제약이 있어 번호가 겹치면 안 된다.
  const attempt = await nextAttemptNo(c.env, user.id, part, lecture);
  let submission: Submission;
  try {
    submission = await insertSubmission(c.env, { user_id: user.id, part, lecture, attempt, answers });
  } catch (err) {
    console.error('insertSubmission 실패', err);
    return c.json({ success: false, message: '저장 중 오류가 발생했습니다. 다시 시도해 주세요.' }, 500);
  }

  // 즉시 응답. 채점·발송은 cron 스케줄러(lib/grade.ts)가 1분 내 처리.
  // attempts = 이번 포함 사용한 횟수 (위젯이 MAX - attempts로 남은 횟수 계산)
  return c.json({
    success: true,
    message: '접수 완료! 채점 결과는 1분 내로 이메일로 보내드려요.',
    attempt,
    // 위젯은 attempts로 남은 횟수를 계산한다 → 회차 번호(attempt)가 아니라
    // 실제로 소진한 횟수를 준다. (error 행이 있으면 둘이 어긋난다)
    attempts: prevCount + 1,
  });
}
