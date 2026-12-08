import { getUserByEmail, countAttempts, getWorksheet } from '../lib/supabase';
export async function verify(c) {
    const body = await c.req.json().catch(() => null);
    if (!body?.email || body.part == null) {
        return c.json({ verified: false, message: 'email, part가 필요합니다.' }, 400);
    }
    const email = String(body.email).trim();
    const part = Number(body.part);
    // lecture는 선택값. 파트 단위 위젯이면 생략(0) → 파트 대표 워크시트.
    const lecture = body.lecture != null ? Number(body.lecture) : 0;
    const user = await getUserByEmail(c.env, email);
    if (!user)
        return c.json({ verified: false, message: '등록된 이메일이 아닙니다.' });
    if (new Date(user.expires_at).getTime() < Date.now())
        return c.json({ verified: false, message: '수강 기간이 만료되었습니다.' });
    const maxAttempts = Number(c.env.MAX_ATTEMPTS || '3');
    const attempts = await countAttempts(c.env, user.id, part, lecture);
    if (attempts >= maxAttempts)
        return c.json({
            verified: false,
            attempts,
            message: `이 강의는 최대 ${maxAttempts}회까지 제출할 수 있습니다.`,
        });
    const worksheet = await getWorksheet(c.env, part, lecture);
    if (!worksheet)
        return c.json({ verified: false, message: '아직 준비되지 않은 강의입니다.' });
    // 채점 포인트(key_point)는 노출하지 않음
    const questions = worksheet.questions.map((q) => ({
        key: q.key,
        q: q.q,
        type: q.type ?? 'text',
        unit: q.unit ?? '',
        placeholder: q.placeholder ?? '',
        min_len: q.min_len ?? 0,
    }));
    return c.json({
        verified: true,
        name: user.name,
        attempts, // 지금까지 사용한 제출 횟수 (위젯이 maxAttempts와 비교)
        nextAttempt: attempts + 1,
        maxAttempts,
        title: worksheet.title ?? (lecture ? `${lecture}강` : `파트${part}`),
        questions,
    });
}
