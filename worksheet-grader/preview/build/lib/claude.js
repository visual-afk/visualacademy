const ANTHROPIC_VERSION = '2023-06-01';
// 8섹션 구조화 출력을 강제하는 tool (이메일 렌더러/타입과 1:1)
const GRADE_TOOL = {
    name: 'submit_grade',
    description: '워크시트 답변을 채점하고 8개 섹션 피드백을 작성한다.',
    input_schema: {
        type: 'object',
        properties: {
            total_score: { type: 'integer', description: '총점 (0~max_score)' },
            summary: { type: 'string', description: '전체 총평 (이 강의 핵심 기준 3~5문장)' },
            reality_numbers: {
                type: 'array',
                description: '숫자 문항을 이천 벤치마크와 비교 (number 문항만)',
                items: {
                    type: 'object',
                    properties: {
                        label: { type: 'string' },
                        value: { type: 'string', description: '수강생 입력값(단위 포함)' },
                        benchmark: { type: 'string', description: '이천 기준(단위 포함)' },
                        comparison: { type: 'string', description: '예: 기준의 27%' },
                        note: { type: 'string', description: '한 줄 해석' },
                        good: { type: 'boolean', description: '기준 이상이면 true' },
                    },
                    required: ['label', 'value', 'benchmark', 'comparison', 'note', 'good'],
                },
            },
            type_diagnosis: {
                type: 'array',
                description: '해당하는 유형 (types 정의 기준)',
                items: {
                    type: 'object',
                    properties: {
                        code: { type: 'string' },
                        name: { type: 'string' },
                        domain: { type: 'string' },
                        matched: { type: 'integer', description: '체크리스트 중 해당 개수' },
                        total: { type: 'integer' },
                        note: { type: 'string' },
                    },
                    required: ['code', 'name', 'domain', 'matched', 'total', 'note'],
                },
            },
            per_question: {
                type: 'array',
                description: '문항별 첨삭',
                items: {
                    type: 'object',
                    properties: {
                        key: { type: 'string' },
                        answer_marked: {
                            type: 'string',
                            description: '학생 답변 원문에 교정 표시. 틀린 부분은 [[del]]취소선텍스트[[/del]] 로, 교정 코멘트는 [[fix]]빨간 코멘트[[/fix]] 로, 잘 쓴 부분 칭찬은 [[good]]파란 코멘트[[/good]] 로 감싼다.',
                        },
                        correct_point: { type: 'string', description: '이 문항 정답 핵심' },
                        praise: { type: 'string', description: '칭찬' },
                        fix: { type: 'string', description: '고칠 점' },
                        actions: {
                            type: 'array',
                            items: { type: 'string' },
                            description: '"내일 당장 해보세요" 3단계',
                        },
                    },
                    required: ['key', 'answer_marked', 'correct_point', 'praise', 'fix', 'actions'],
                },
            },
            similar_persona: {
                type: 'object',
                description: 'personas 중 가장 가까운 인물',
                properties: {
                    code: { type: 'string' },
                    name: { type: 'string' },
                    comparison: { type: 'string', description: '왜 비슷한지 + 그가 바뀐 방법' },
                },
                required: ['code', 'name', 'comparison'],
            },
            recommended_lectures: {
                type: 'array',
                description: 'lectures 중 약점 기반 추천',
                items: {
                    type: 'object',
                    properties: {
                        part: { type: 'integer' },
                        lecture: { type: 'integer' },
                        title: { type: 'string' },
                        reason: { type: 'string' },
                    },
                    required: ['part', 'lecture', 'title', 'reason'],
                },
            },
            weekly_mission: {
                type: 'object',
                properties: {
                    title: { type: 'string' },
                    items: { type: 'array', items: { type: 'string' } },
                    connection: { type: 'string', description: '다음 워크시트와의 연결 한 줄' },
                },
                required: ['title', 'items', 'connection'],
            },
        },
        required: [
            'total_score',
            'summary',
            'reality_numbers',
            'type_diagnosis',
            'per_question',
            'recommended_lectures',
            'weekly_mission',
        ],
    },
};
// 변하지 않는 큰 블록 (캐싱 대상) — system_prompt + 대본 + 참조 4종
function buildCachedSystemText(worksheet, ref) {
    const L = [];
    L.push(worksheet.system_prompt);
    L.push('\n## 출력 규칙');
    L.push('submit_grade 도구로만 결과를 제출하세요. answer_marked에는 학생 답변 원문을 그대로 두되, 틀린 부분은 [[del]]...[[/del]], 교정 코멘트는 [[fix]]...[[/fix]], 잘한 부분 칭찬은 [[good]]...[[/good]] 마커로 표시하세요.');
    if (worksheet.lecture_script)
        L.push(`\n## 강의 대본\n${worksheet.lecture_script}`);
    L.push('\n## 이천 벤치마크 (현실 숫자 비교용)');
    for (const b of ref.benchmarks)
        L.push(`- ${b.metric_key}(${b.label}): 기준 ${b.ideal_value}${b.unit ?? ''} — ${b.note ?? ''}`);
    L.push('\n## 유형 정의 (해당 유형 진단용)');
    for (const t of ref.types)
        L.push(`- [${t.code}] ${t.name} (${t.domain ?? ''}): ${t.description ?? ''} / 판정기준: ${(t.criteria ?? []).join(' | ')}`);
    L.push('\n## 교안 인물 (비슷한 인물 매칭용)');
    for (const p of ref.personas)
        L.push(`- [${p.code}] ${p.name}: ${JSON.stringify(p.stats)} — ${p.story ?? ''}`);
    L.push('\n## 강의 카탈로그 (추천 강의용)');
    for (const l of ref.lectures)
        L.push(`- 파트${l.part}-${l.lecture}강 ${l.title} [${(l.topic_tags ?? []).join(',')}]: ${l.summary ?? ''}`);
    return L.join('\n');
}
// 매번 새로 넣는 작은 부분 — 이번 답변 + 이전 답변 요약
function buildUserContent(worksheet, answers, previous) {
    const L = [];
    L.push(`# 채점 대상: 파트 ${worksheet.part} - ${worksheet.lecture}강${worksheet.title ? ` (${worksheet.title})` : ''} / 만점 ${worksheet.max_score}`);
    if (previous.length > 0) {
        L.push('\n## 이 수강생의 이전 답변 (일관성·성장 참조)');
        for (const s of previous) {
            L.push(`- 파트${s.part}-${s.lecture}강(점수 ${s.score ?? '?'}):`);
            for (const [k, v] of Object.entries(s.answers ?? {}))
                L.push(`    ${k}: ${truncate(v, 200)}`);
        }
    }
    L.push('\n## 이번 강의 문항과 답변');
    for (const q of worksheet.questions) {
        const ans = answers[q.key] ?? '(미응답)';
        L.push(`### ${q.key}. ${q.q}`);
        if (q.type === 'number' && q.benchmark_key)
            L.push(`  (숫자 문항 · 단위 ${q.unit ?? ''} · 벤치마크 ${q.benchmark_key}와 비교)`);
        if (q.key_point)
            L.push(`  채점 포인트: ${q.key_point}`);
        L.push(`  수강생 답변: ${ans}`);
    }
    L.push('\n위 답변을 채점하고 submit_grade로 제출하세요.');
    return L.join('\n');
}
function truncate(s, n) {
    if (typeof s !== 'string')
        return String(s ?? '');
    return s.length > n ? s.slice(0, n) + '…' : s;
}
export async function gradeSubmission(env, worksheet, ref, answers, previous) {
    const body = {
        model: env.CLAUDE_MODEL || 'claude-opus-4-8',
        max_tokens: 4096,
        // 큰 블록 1개를 cache_control로 캐싱 (90% 할인)
        system: [
            {
                type: 'text',
                text: buildCachedSystemText(worksheet, ref),
                cache_control: { type: 'ephemeral' },
            },
        ],
        tools: [GRADE_TOOL],
        tool_choice: { type: 'tool', name: 'submit_grade' },
        messages: [{ role: 'user', content: buildUserContent(worksheet, answers, previous) }],
    };
    const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'x-api-key': env.ANTHROPIC_API_KEY,
            'anthropic-version': ANTHROPIC_VERSION,
            'content-type': 'application/json',
        },
        body: JSON.stringify(body),
    });
    if (!res.ok)
        throw new Error(`Claude API 실패 (${res.status}): ${await res.text()}`);
    const data = (await res.json());
    const toolUse = data.content.find((c) => c.type === 'tool_use' && c.name === 'submit_grade');
    if (!toolUse?.input)
        throw new Error('Claude가 채점 결과(tool_use)를 반환하지 않음');
    return toolUse.input;
}
