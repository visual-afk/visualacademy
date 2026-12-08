// Claude 첨삭 (파트 공용). Messages API + forced tool_use 로 구조화 첨삭을 받는다.
// 변하지 않는 큰 덩어리(파트 rubric 전문)를 cache_control 한 블록으로 묶어 90% 할인.
// 매번 새로 넣는 건 수강생 제출 데이터뿐. (claude-part0에서 일반화)
import type { Env } from './types';

const ANTHROPIC_VERSION = '2023-06-01';

export interface GradeInput {
  systemText: string; // rubric 전문 + 출력 규칙 (캐싱 대상)
  tool: Record<string, unknown>; // Anthropic tool 스키마 (name 필드 포함)
  userContent: string; // 이번 제출 데이터
}

// 일시적 장애 — 재시도하면 대개 풀린다. 524는 Anthropic API 앞단(Cloudflare)의 타임아웃으로,
// 2000플랜 쪽에서 실제로 학생 제출을 며칠씩 멈춰 세운 원인이었다.
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 529]);
const MAX_CLAUDE_TRIES = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

// 모델이 가끔 배열/객체 필드를 JSON "문자열"로 돌려준다.
// autoceo에서도 실제로 `fb.approvals?.find is not a function`으로 한 건이 통째로 죽었다.
// 파트마다 필드명이 달라 하드코딩할 수 없으므로, tool 스키마의 타입 선언을 보고 보정한다.
function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return [parsed];
    } catch {
      /* 파싱 실패 → 빈 배열 */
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

type JsonSchema = {
  type?: string;
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
};

// 스키마가 array/object라고 선언한 자리에 문자열이 오면 파싱해서 제자리에 돌려놓는다.
// 스키마에 없는 필드는 그대로 통과시킨다(빌더가 쓰고 있을 수 있으므로 버리지 않는다).
export function normalizeBySchema(value: unknown, schema?: JsonSchema): unknown {
  if (!schema) return value;

  if (schema.type === 'array') {
    const arr = asArray(value);
    return schema.items ? arr.map((v) => normalizeBySchema(v, schema.items)) : arr;
  }

  if (schema.type === 'object') {
    const obj = asObject(value);
    if (!obj) return value;
    const out: Record<string, unknown> = { ...obj };
    for (const [key, sub] of Object.entries(schema.properties ?? {})) {
      if (key in out) out[key] = normalizeBySchema(out[key], sub);
    }
    return out;
  }

  return value;
}

// tool_use 결과를 그 파트의 tool 스키마 모양으로 정규화한다.
export function normalizeToolOutput<T>(raw: unknown, tool: Record<string, unknown>): T {
  const schema = (tool as { input_schema?: JsonSchema }).input_schema;
  if (!schema) return raw as T;
  return normalizeBySchema(raw, schema) as T;
}

export async function grade<T = unknown>(env: Env, input: GradeInput): Promise<T> {
  const toolName = (input.tool as { name?: string }).name;
  if (!toolName) throw new Error('tool.name 누락');

  const body = {
    model: env.CLAUDE_MODEL || 'claude-sonnet-4-6',
    max_tokens: 8192,
    temperature: 0, // 첨삭 일관성
    system: [
      {
        type: 'text',
        text: input.systemText,
        cache_control: { type: 'ephemeral' },
      },
    ],
    tools: [input.tool],
    tool_choice: { type: 'tool', name: toolName },
    messages: [{ role: 'user', content: input.userContent }],
  };

  const res = await callClaudeWithRetry(env, body);

  const result = (await res.json()) as {
    stop_reason?: string;
    content: Array<{ type: string; name?: string; input?: unknown }>;
  };
  // max_tokens로 잘리면 tool_use JSON이 불완전 → 섹션 누락. 저장·발송하지 말고 에러(재시도 대상).
  if (result.stop_reason === 'max_tokens')
    throw new Error('Claude 첨삭 결과가 max_tokens로 잘림 — max_tokens 상향 필요');
  const toolUse = result.content.find((c) => c.type === 'tool_use' && c.name === toolName);
  if (!toolUse?.input) throw new Error('Claude가 첨삭 결과(tool_use)를 반환하지 않음');
  return normalizeToolOutput<T>(toolUse.input, input.tool);
}
