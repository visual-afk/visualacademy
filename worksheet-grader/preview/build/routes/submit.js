import { getUserByEmail, countAttempts, getWorksheet, getReferenceData, getPreviousSubmissions, getNextLecture, countCompletedLectures, insertSubmission, getGroup, markScored, markError, } from '../lib/supabase';
import { gradeSubmission } from '../lib/claude';
import { buildEmailHtml } from '../lib/email';
import { sendEmail } from '../lib/resend';
export async function submit(c) {
    const body = await c.req.json().catch(() => null);
    if (!body?.email || body.part == null || !body.answers)
        return c.json({ success: false, message: 'email, part, answers가 필요합니다.' }, 400);
    const email = String(body.email).trim();
    const part = Number(body.part);
    const lecture = body.lecture != null ? Number(body.lecture) : 0;
    const answers = body.answers;
    const user = await getUserByEmail(c.env, email);
    if (!user)
        return c.json({ success: false, message: '등록된 이메일이 아닙니다.' }, 403);
    if (new Date(user.expires_at).getTime() < Date.now())
        return c.json({ success: false, message: '수강 기간이 만료되었습니다.' }, 403);
    const maxAttempts = Number(c.env.MAX_ATTEMPTS || '3');
    const prevCount = await countAttempts(c.env, user.id, part, lecture);
    if (prevCount >= maxAttempts)
        return c.json({ success: false, message: `최대 ${maxAttempts}회까지 제출 가능합니다.` }, 409);
    const worksheet = await getWorksheet(c.env, part, lecture);
    if (!worksheet)
        return c.json({ success: false, message: '아직 준비되지 않은 강의입니다.' }, 404);
    // 최소 글자수 검증
    for (const q of worksheet.questions) {
        const a = (answers[q.key] ?? '').trim();
        if (!a)
            return c.json({ success: false, message: '모든 문항을 작성해 주세요.' }, 400);
        if (q.min_len && a.length < q.min_len)
            return c.json({ success: false, message: `'${q.q.slice(0, 12)}…' 답변을 ${q.min_len}자 이상 작성해 주세요.` }, 400);
    }
    const attempt = prevCount + 1;
    let submission;
    try {
        submission = await insertSubmission(c.env, { user_id: user.id, part, lecture, attempt, answers });
    }
    catch (err) {
        console.error('insertSubmission 실패', err);
        return c.json({ success: false, message: '저장 중 오류가 발생했습니다. 다시 시도해 주세요.' }, 500);
    }
    c.executionCtx.waitUntil(processGrading(c.env, submission.id, user, worksheet, answers, attempt, maxAttempts).catch(async (err) => {
        console.error('백그라운드 채점 실패', err);
        await markError(c.env, submission.id, String(err?.message ?? err));
    }));
    // attempts = 이번 포함 사용한 횟수 (위젯이 MAX - attempts로 남은 횟수 계산)
    return c.json({ success: true, message: '접수 완료! 채점 결과는 이메일로 보내드립니다.', attempt, attempts: attempt });
}
async function processGrading(env, submissionId, user, worksheet, answers, attempt, maxAttempts) {
    // 채점 재료 병렬 수집
    const [ref, previous, nextLec] = await Promise.all([
        getReferenceData(env),
        getPreviousSubmissions(env, user.id, worksheet.part, worksheet.lecture),
        getNextLecture(env, worksheet.part, worksheet.lecture),
    ]);
    // Claude 채점
    const feedback = await gradeSubmission(env, worksheet, ref, answers, previous);
    // 다음 워크시트 예고: AI가 안 채웠으면 카탈로그 제목으로 보강
    if (!feedback.next_worksheet_preview && nextLec)
        feedback.next_worksheet_preview = {
            questions: [`${nextLec.title} 관련 질문이 이어집니다.`],
        };
    // 2000클럽 진행 (이번 제출 포함 카운트)
    const clubTotal = Number(env.CLUB_REQUIRED_LECTURES || '8');
    const completedBefore = await countCompletedLectures(env, user.id);
    const clubDone = completedBefore + 1; // 이번 강의가 막 scored 됨
    const html = buildEmailHtml({
        user,
        worksheet,
        attempt,
        feedback,
        clubDone: Math.min(clubDone, clubTotal),
        clubTotal,
        remainingAttempts: Math.max(0, maxAttempts - attempt),
    });
    await markScored(env, submissionId, { score: feedback.total_score, feedback, email_html: html });
    const subject = `[2000플랜] 파트${worksheet.part}-${worksheet.lecture}강 채점 결과 (${feedback.total_score}/${worksheet.max_score}점)`;
    await sendEmail(env, { to: user.email, subject, html });
    // 단체면 원장 사본
    if (user.group_id && user.type === 'team_member') {
        const group = await getGroup(env, user.group_id);
        if (group?.admin_email && group.admin_email !== user.email)
            await sendEmail(env, {
                to: group.admin_email,
                subject: `[원장용 사본] ${user.name}님 — 파트${worksheet.part}-${worksheet.lecture}강 (${feedback.total_score}점)`,
                html,
            });
    }
}
