function headers(env, extra = {}) {
    return {
        apikey: env.SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
        'Content-Type': 'application/json',
        ...extra,
    };
}
function rest(env, path) {
    return `${env.SUPABASE_URL}/rest/v1/${path}`;
}
async function ok(res, ctx) {
    if (!res.ok)
        throw new Error(`Supabase ${ctx} 실패 (${res.status}): ${await res.text()}`);
}
export async function getUserByEmail(env, email) {
    const res = await fetch(rest(env, `users?email=ilike.${encodeURIComponent(email)}&limit=1`), {
        headers: headers(env),
    });
    await ok(res, 'getUserByEmail');
    return (await res.json())[0] ?? null;
}
export async function getGroup(env, groupId) {
    const res = await fetch(rest(env, `groups?id=eq.${groupId}&limit=1`), { headers: headers(env) });
    await ok(res, 'getGroup');
    return (await res.json())[0] ?? null;
}
// 특정 강의 제출 수 (재제출 횟수 체크)
export async function countAttempts(env, userId, part, lecture) {
    const res = await fetch(rest(env, `submissions?user_id=eq.${userId}&part=eq.${part}&lecture=eq.${lecture}&select=id`), { headers: headers(env, { Prefer: 'count=exact' }) });
    await ok(res, 'countAttempts');
    const range = res.headers.get('content-range');
    if (range?.includes('/')) {
        const total = parseInt(range.split('/')[1], 10);
        if (!Number.isNaN(total))
            return total;
    }
    return (await res.json()).length;
}
// 2000클럽 진행: 채점 완료(scored)된 서로 다른 강의 수
export async function countCompletedLectures(env, userId) {
    const res = await fetch(rest(env, `submissions?user_id=eq.${userId}&status=eq.scored&select=part,lecture`), { headers: headers(env) });
    await ok(res, 'countCompletedLectures');
    const rows = (await res.json());
    return new Set(rows.map((r) => `${r.part}-${r.lecture}`)).size;
}
export async function getWorksheet(env, part, lecture) {
    const res = await fetch(rest(env, `worksheets?part=eq.${part}&lecture=eq.${lecture}&limit=1`), {
        headers: headers(env),
    });
    await ok(res, 'getWorksheet');
    return (await res.json())[0] ?? null;
}
// 다음 강의 (다음예고용): 같은 파트 다음 강의 → 없으면 다음 파트 첫 강의
export async function getNextLecture(env, part, lecture) {
    const res = await fetch(rest(env, `lectures?or=(and(part.eq.${part},lecture.gt.${lecture}),part.gt.${part})&order=part.asc,lecture.asc&limit=1`), { headers: headers(env) });
    await ok(res, 'getNextLecture');
    return (await res.json())[0] ?? null;
}
// 참조 데이터 4종 (캐싱 블록 재료)
export async function getReferenceData(env) {
    const [b, t, p, l] = await Promise.all([
        fetch(rest(env, 'benchmarks?select=*'), { headers: headers(env) }),
        fetch(rest(env, 'types?select=*'), { headers: headers(env) }),
        fetch(rest(env, 'personas?select=*'), { headers: headers(env) }),
        fetch(rest(env, 'lectures?select=*&order=part.asc,lecture.asc'), { headers: headers(env) }),
    ]);
    for (const [r, c] of [
        [b, 'benchmarks'],
        [t, 'types'],
        [p, 'personas'],
        [l, 'lectures'],
    ])
        await ok(r, c);
    return {
        benchmarks: await b.json(),
        types: await t.json(),
        personas: await p.json(),
        lectures: await l.json(),
    };
}
// 이전 파트 답변들 (맥락 참조)
export async function getPreviousSubmissions(env, userId, beforePart, beforeLecture) {
    const res = await fetch(rest(env, `submissions?user_id=eq.${userId}&status=eq.scored&order=part.asc,lecture.asc,attempt.asc&select=part,lecture,attempt,answers,score`), { headers: headers(env) });
    await ok(res, 'getPreviousSubmissions');
    const rows = (await res.json());
    return rows.filter((s) => s.part < beforePart || (s.part === beforePart && s.lecture < beforeLecture));
}
export async function insertSubmission(env, data) {
    const res = await fetch(rest(env, 'submissions'), {
        method: 'POST',
        headers: headers(env, { Prefer: 'return=representation' }),
        body: JSON.stringify({ ...data, status: 'pending' }),
    });
    await ok(res, 'insertSubmission');
    return (await res.json())[0];
}
export async function markScored(env, submissionId, fields) {
    const res = await fetch(rest(env, `submissions?id=eq.${submissionId}`), {
        method: 'PATCH',
        headers: headers(env),
        body: JSON.stringify({ ...fields, status: 'scored', scored_at: new Date().toISOString() }),
    });
    await ok(res, 'markScored');
}
export async function markError(env, submissionId, errorMsg) {
    const res = await fetch(rest(env, `submissions?id=eq.${submissionId}`), {
        method: 'PATCH',
        headers: headers(env),
        body: JSON.stringify({ status: 'error', error_msg: errorMsg.slice(0, 1000) }),
    });
    if (!res.ok)
        console.error('markError 기록 실패', await res.text());
}
