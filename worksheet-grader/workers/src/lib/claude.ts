// Claude 채점. Messages API + forced tool_use 로 8섹션 구조화 결과를 받는다.
// 변하지 않는 큰 덩어리(시스템 프롬프트 + 대본 + 벤치마크 + 7유형 + 인물 + 카탈로그)를
// cache_control 한 블록으로 묶어 90% 할인. 매번 새로 넣는 건 수강생 답변뿐.
import type { Env, Worksheet, Submission, Feedback, ReferenceData } from './types';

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
              description:
                '학생 답변 원문에 교정 표시. 틀린 부분은 [[del]]취소선텍스트[[/del]] 로, 교정 코멘트는 [[fix]]빨간 코멘트[[/fix]] 로, 잘 쓴 부분 칭찬은 [[good]]파란 코멘트[[/good]] 로 감싼다.',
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
} as const;

// 변하지 않는 큰 블록 (캐싱 대상) — system_prompt + 대본 + 참조 4종
function buildCachedSystemText(worksheet: Worksheet, ref: ReferenceData): string {
  const L: string[] = [];
  L.push(worksheet.system_prompt);
  L.push('\n## 출력 규칙');
  L.push(
    'submit_grade 도구로만 결과를 제출하세요. answer_marked에는 학생 답변 원문을 그대로 두되, 틀린 부분은 [[del]]...[[/del]], 교정 코멘트는 [[fix]]...[[/fix]], 잘한 부분 칭찬은 [[good]]...[[/good]] 마커로 표시하세요.',
  );
  if (worksheet.lecture_script) L.push(`\n## 강의 대본\n${worksheet.lecture_script}`);

  L.push('\n## 이천 벤치마크 (현실 숫자 비교용)');
  for (const b of ref.benchmarks)
    L.push(`- ${b.metric_key}(${b.label}): 기준 ${b.ideal_value}${b.unit ?? ''} — ${b.note ?? ''}`);

  L.push('\n## 유형 정의 (해당 유형 진단용)');
  for (const t of ref.types)
    L.push(
      `- [${t.code}] ${t.name} (${t.domain ?? ''}): ${t.description ?? ''} / 판정기준: ${(t.criteria ?? []).join(' | ')}`,
    );

  L.push('\n## 교안 인물 (비슷한 인물 매칭용)');
  for (const p of ref.personas)
    L.push(`- [${p.code}] ${p.name}: ${JSON.stringify(p.stats)} — ${p.story ?? ''}`);

  L.push('\n## 강의 카탈로그 (추천 강의용)');
  for (const l of ref.lectures)
    L.push(
      `- 파트${l.part}-${l.lecture}강 ${l.title} [${(l.topic_tags ?? []).join(',')}]: ${l.summary ?? ''}`,
    );

  return L.join('\n');
}

// 매번 새로 넣는 작은 부분 — 이번 답변 + 이전 답변 요약
function buildUserContent(
  worksheet: Worksheet,
  answers: Record<string, string>,
  previous: Submission[],
): string {
  const L: string[] = [];
  L.push(`# 채점 대상: 파트 ${worksheet.part} - ${worksheet.lecture}강${worksheet.title ? ` (${worksheet.title})` : ''} / 만점 ${worksheet.max_score}`);

  if (previous.length > 0) {
    L.push('\n## 이 수강생의 이전 답변 (일관성·성장 참조)');
    for (const s of previous) {
      L.push(`- 파트${s.part}-${s.lecture}강(점수 ${s.score ?? '?'}):`);
      for (const [k, v] of Object.entries(s.answers ?? {})) L.push(`    ${k}: ${truncate(v, 200)}`);
    }
  }

  L.push('\n## 이번 강의 문항과 답변');
  for (const q of worksheet.questions) {
    const ans = answers[q.key] ?? '(미응답)';
    L.push(`### ${q.key}. ${q.q}`);
    if (q.type === 'number' && q.benchmark_key)
      L.push(`  (숫자 문항 · 단위 ${q.unit ?? ''} · 벤치마크 ${q.benchmark_key}와 비교)`);
    if (q.key_point) L.push(`  채점 포인트: ${q.key_point}`);
    L.push(`  수강생 답변: ${ans}`);
  }
  L.push('\n위 답변을 채점하고 submit_grade로 제출하세요.');
  return L.join('\n');
}

function truncate(s: string, n: number): string {
  if (typeof s !== 'string') return String(s ?? '');
  return s.length > n ? s.slice(0, n) + '…' : s;
}

// 일시적 장애 — 재시도하면 대개 풀린다.
// 524는 Anthropic API 앞단(Cloudflare)의 타임아웃으로, 실제로 채점이 몰리는 시간대에 관측됐다.
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 529]);
const MAX_CLAUDE_TRIES = 3;

async function callClaudeWithRetry(env: Env, body: unknown): Promise<Response> {
  let lastErr = '';
  for (let attempt = 1; attempt <= MAX_CLAUDE_TRIES; attempt++) {
    let res: Response;
    try {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': env.ANTHROPIC_API_KEY,
          'anthropic-version': ANTHROPIC_VERSION,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      // 네트워크 단절 등 — fetch 자체가 실패한 경우도 재시도 대상
      lastErr = `네트워크 오류: ${String((err as Error)?.message ?? err)}`;
      if (attempt === MAX_CLAUDE_TRIES) break;
      await sleep(attempt * 2000);
      continue;
    }

    if (res.ok) return res;

    const text = await res.text();
    lastErr = `Claude API 실패 (${res.status}): ${text}`;
    if (!RETRYABLE_STATUS.has(res.status) || attempt === MAX_CLAUDE_TRIES) break;

    console.warn(`Claude 일시 장애 — ${attempt}/${MAX_CLAUDE_TRIES} 재시도`, res.status);
    await sleep(attempt * 2000); // 2s → 4s
  }
  throw new Error(lastErr || 'Claude API 실패');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 모델이 가끔 배열/객체 필드를 JSON "문자열"로 돌려준다 (per_question이 대표적).
// 그대로 두면 email.ts의 `feedback.per_question?.find`가
// "per_question?.find is not a function"으로 터지고, 채점 전체가 실패 처리됐다.
function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return [parsed];
    } catch {
      /* 파싱 실패 → 아래에서 빈 배열 */
    }
  }
  return [];
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* 무시 */
    }
  }
  return null;
}

// 모델이 per_question의 key를 워크시트 키("q1")가 아니라 문항 전문("q1. 뭐가 차이일까요?")으로
// 돌려준 적이 있다. email.ts는 key가 정확히 일치하는 항목만 찾으므로, 그때 한 학생은
// "문항별 첨삭"이 헤더만 남고 통째로 빈 메일을 받았다(2026-09-03). 그래서 키를 보정한다.
function normalizeKey(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, '');
}

function resolveQuestionKeys(
  items: Record<string, unknown>[],
  worksheetKeys: string[],
): Record<string, unknown>[] {
  if (!worksheetKeys.length) return items;
  const byExact = new Map(worksheetKeys.map((k) => [k, k]));
  const byLoose = new Map(worksheetKeys.map((k) => [normalizeKey(k), k]));

  const resolved = items.map((item, i) => {
    const raw = String(item.key ?? '');
    // ① 완전 일치
    if (byExact.has(raw)) return item;
    // ② 첫 구분자 앞부분만 — "q1. 뭐가 차이일까요?" → "q1"
    const head = raw.split(/[.·:)\]\s]/)[0];
    // ③ 대소문자·공백 무시
    const fixed = byExact.get(head) ?? byLoose.get(normalizeKey(head)) ?? byLoose.get(normalizeKey(raw));
    if (fixed) {
      console.warn('per_question key 보정', { from: raw, to: fixed });
      return { ...item, key: fixed };
    }
    return item;
  });

  // ④ 그래도 못 맞춘 게 있고 개수가 워크시트와 같으면 순서 기준으로 채운다.
  const stillWrong = resolved.filter((r) => !byExact.has(String(r.key ?? '')));
  if (stillWrong.length && resolved.length === worksheetKeys.length) {
    console.warn('per_question key 순서 기준 폴백', {
      unresolved: stillWrong.map((r) => String(r.key ?? '')),
    });
    return resolved.map((item, i) => ({ ...item, key: worksheetKeys[i] }));
  }
  return resolved;
}

// tool_use 결과를 Feedback 모양으로 정규화한다. 한 필드가 이상해도 채점 전체를 버리지 않는다.
export function normalizeFeedback(
  raw: Record<string, unknown>,
  worksheetKeys: string[] = [],
): Feedback {
  const perQuestion = resolveQuestionKeys(
    asArray(raw.per_question).map((q) => {
      const o = (asObject(q) ?? {}) as Record<string, unknown>;
      return { ...o, actions: asArray(o.actions).map(String) };
    }),
    worksheetKeys,
  );

  const mission = asObject(raw.weekly_mission);
  const preview = asObject(raw.next_worksheet_preview);

  return {
    ...raw,
    total_score: Number(raw.total_score) || 0,
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    reality_numbers: asArray(raw.reality_numbers),
    type_diagnosis: asArray(raw.type_diagnosis),
    per_question: perQuestion,
    similar_persona: asObject(raw.similar_persona),
    recommended_lectures: asArray(raw.recommended_lectures),
    weekly_mission: mission ? { ...mission, items: asArray(mission.items).map(String) } : null,
    next_worksheet_preview: preview ? { ...preview, questions: asArray(preview.questions).map(String) } : null,
  } as unknown as Feedback;
}

export async function gradeSubmission(
  env: Env,
  worksheet: Worksheet,
  ref: ReferenceData,
  answers: Record<string, string>,
  previous: Submission[],
): Promise<Feedback> {
  const body = {
    model: env.CLAUDE_MODEL || 'claude-opus-4-8',
    // 8섹션 전체(서술형 문항별 첨삭 포함)가 4096으로는 잘려 일부 섹션이 빈 채로
    // 저장·발송되던 문제가 있었다. 실측 ~5.3k 토큰 → 여유 있게 8192.
    max_tokens: 8192,
    temperature: 0, // 채점 일관성 — 같은 답변은 매번 같은 점수가 나오도록 고정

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

  const res = await callClaudeWithRetry(env, body);

  const data = (await res.json()) as {
    stop_reason?: string;
    content: Array<{ type: string; name?: string; input?: unknown }>;
  };
  // max_tokens로 잘리면 tool_use JSON이 불완전 → 완성 못 한 섹션이 통째로 누락된다.
  // 잘린 결과를 저장·발송하면 "빈 이메일"이 되므로, 조용히 넘기지 말고 에러로 처리(재시도 대상).
  if (data.stop_reason === 'max_tokens')
    throw new Error('Claude 채점 결과가 max_tokens로 잘림 — max_tokens 상향 필요');
  const toolUse = data.content.find((c) => c.type === 'tool_use' && c.name === 'submit_grade');
  if (!toolUse?.input) throw new Error('Claude가 채점 결과(tool_use)를 반환하지 않음');
  return normalizeFeedback(
    toolUse.input as Record<string, unknown>,
    worksheet.questions.map((q) => q.key),
  );
}
