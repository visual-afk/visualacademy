// Supabase REST(PostgREST) 헬퍼. fetch만 사용. service_role 키 → RLS 우회.
import type { Env, Submission } from './types';

function headers(env: Env, extra: Record<string, string> = {}) {
  return {
    apikey: env.SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}
function rest(env: Env, path: string) {
  return `${env.SUPABASE_URL}/rest/v1/${path}`;
}
// 2000플랜과 같은 Supabase 프로젝트를 공유하므로 테이블명을 접두사로 분리(충돌 방지).
const TABLE = 'autoceo_submissions';
async function ok(res: Response, ctx: string) {
  if (!res.ok) throw new Error(`Supabase ${ctx} 실패 (${res.status}): ${await res.text()}`);
}

// ---------------------------------------------------------------------
// users — 대표(수강생) 프로필. 2000플랜과 같은 Supabase 프로젝트의 users 표를 공유한다.
//   오토사장반은 단체 수강이 없으므로 개인(individual) 등록만 지원.
// ---------------------------------------------------------------------
type UserRow = { id: string; email: string; name: string | null; salon_name: string | null };


// ILIKE에서 `_`는 한 글자 와일드카드이고 encodeURIComponent가 이를 이스케이프하지 않는다.
// 그래서 a_b@x.com 조회가 기존 aXb@x.com 행에 걸려 남의 프로필을 덮어쓸 수 있었다.
// (visual__bb@naver.com 처럼 언더바가 든 주소가 실제로 쓰이고 있다)
// 인덱스를 살리려 조회는 ILIKE 그대로 두되, 돌려받은 행이 정말 그 주소인지 확인한다.
function pickExact<T>(rows: T[], emailOf: (r: T) => string, wanted: string): T | null {
  const want = wanted.trim().toLowerCase();
  return rows.find((r) => (emailOf(r) ?? '').trim().toLowerCase() === want) ?? null;
}

export async function getUserByEmail(env: Env, email: string): Promise<UserRow | null> {
  const res = await fetch(
    rest(env, `users?email=ilike.${encodeURIComponent(email)}&select=id,email,name,salon_name&limit=20`),
    { headers: headers(env) },
  );
  await ok(res, 'getUserByEmail');
  return pickExact((await res.json()) as UserRow[], (r) => r.email, email);
}

// 신규 개인 대표 생성. 등록 페이지가 구매자 전용이라는 전제 → 결제 확인 없이 신뢰. 기본 12개월.
export async function createIndividualUser(
  env: Env,
  fields: { email: string; name: string; salon_name: string; phone: string; alimtalk_consent: boolean },
): Promise<void> {
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const res = await fetch(rest(env, 'users'), {
    method: 'POST',
    headers: headers(env, { Prefer: 'return=minimal' }),
    body: JSON.stringify({
      email: fields.email,
      name: fields.name,
      salon_name: fields.salon_name,
      phone: fields.phone,
      alimtalk_consent: fields.alimtalk_consent,
      type: 'individual',
      expires_at: expires,
    }),
  });
  await ok(res, 'createIndividualUser');
}

// 기존 대표 프로필 갱신 (이름/소속사/휴대폰/알림톡동의). type·expires_at 등은 보존.
export async function updateProfile(
  env: Env,
  userId: string,
  fields: { name: string; salon_name: string; phone: string; alimtalk_consent: boolean },
): Promise<void> {
  const res = await fetch(rest(env, `users?id=eq.${userId}`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({
      name: fields.name,
      salon_name: fields.salon_name,
      phone: fields.phone,
      alimtalk_consent: fields.alimtalk_consent,
    }),
  });
  await ok(res, 'updateProfile');
}

// 제출 저장 (status=pending). 채점은 cron이 처리.
export async function insertSubmission(
  env: Env,
  fields: { email: string; part_number: number; data: unknown; marketing_consent: boolean },
): Promise<Submission> {
  const res = await fetch(rest(env, TABLE), {
    method: 'POST',
    headers: headers(env, { Prefer: 'return=representation' }),
    body: JSON.stringify({ ...fields, status: 'pending' }),
  });
  await ok(res, 'insertSubmission');
  return ((await res.json()) as Submission[])[0];
}

// scored_at(=점유 시각)이 비었거나 cutoff보다 오래됨 = 미점유 또는 끊긴 작업(재시도 대상).
export async function getPendingSubmissions(
  env: Env,
  limit: number,
  staleCutoffIso: string,
): Promise<Submission[]> {
  const res = await fetch(
    rest(
      env,
      `${TABLE}?status=eq.pending&or=(scored_at.is.null,scored_at.lt.${staleCutoffIso})&order=created_at.asc&limit=${limit}&select=*`,
    ),
    { headers: headers(env) },
  );
  await ok(res, 'getPendingSubmissions');
  return (await res.json()) as Submission[];
}

// cron: 제출 1건 점유(claim). scored_at에 현재 시각을 찍어 다른 cron의 중복 채점을 막는다.
// 끊긴 작업(scored_at < cutoff)도 다시 점유 가능 → 자동 재시도.
export async function claimSubmission(
  env: Env,
  id: string,
  staleCutoffIso: string,
): Promise<boolean> {
  const res = await fetch(
    rest(
      env,
      `${TABLE}?id=eq.${id}&status=eq.pending&or=(scored_at.is.null,scored_at.lt.${staleCutoffIso})`,
    ),
    {
      method: 'PATCH',
      headers: headers(env, { Prefer: 'return=representation' }),
      body: JSON.stringify({ scored_at: new Date().toISOString() }),
    },
  );
  await ok(res, 'claimSubmission');
  return ((await res.json()) as unknown[]).length > 0;
}

export async function markScored(
  env: Env,
  submissionId: string,
  // email_html은 렌더 전에 markScored를 먼저 호출하므로 null이 될 수 있다
  // (saveEmailHtml이 곧바로 채운다).
  fields: { feedback: unknown; email_html: string | null },
): Promise<void> {
  const res = await fetch(rest(env, `${TABLE}?id=eq.${submissionId}`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({
      ...fields,
      status: 'scored',
      error_msg: null,
      scored_at: new Date().toISOString(),
    }),
  });
  await ok(res, 'markScored');
}

// 렌더까지 끝난 뒤 email_html만 채운다. markScored를 먼저 하고 렌더는 나중에 하기 때문에,
// 렌더가 죽어도 채점 결과(feedback)는 이미 저장돼 있다.
export async function saveEmailHtml(
  env: Env,
  submissionId: string,
  html: string,
): Promise<void> {
  const res = await fetch(rest(env, `${TABLE}?id=eq.${submissionId}`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({ email_html: html }),
  });
  if (!res.ok) console.error('saveEmailHtml 실패', await res.text());
}

// error_msg 앞에 붙는 자동재시도 카운터. 이게 없으면 재큐잉이 무한 루프가 된다.
export const RETRY_TAG = /^\[자동재시도 (\d+)회\]\s*/;
export function retryCountOf(errorMsg: string | null | undefined): number {
  return Number(RETRY_TAG.exec(errorMsg ?? '')?.[1] ?? 0);
}

async function getErrorMsg(env: Env, submissionId: string): Promise<string | null> {
  const res = await fetch(rest(env, `${TABLE}?id=eq.${submissionId}&select=error_msg`), {
    headers: headers(env),
  });
  if (!res.ok) return null;
  return ((await res.json()) as { error_msg: string | null }[])[0]?.error_msg ?? null;
}

// 실패 기록. status=eq.pending 조건이 핵심 — 이게 없으면 채점을 마치고 저장까지 끝난
// 건(scored)을 메일 발송 실패 하나로 error로 덮어버리고, cron은 pending만 집으므로
// 그 제출은 영원히 재시도되지 않는다.
export async function markError(env: Env, submissionId: string, errorMsg: string): Promise<void> {
  // 재큐잉으로 붙은 카운터는 살려둔다 (새 에러 메시지가 덮어쓰면 무한 재시도).
  const count = retryCountOf(await getErrorMsg(env, submissionId));
  const tag = count > 0 ? `[자동재시도 ${count}회] ` : '';
  const res = await fetch(rest(env, `${TABLE}?id=eq.${submissionId}&status=eq.pending`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({ status: 'error', error_msg: (tag + errorMsg).slice(0, 1000) }),
  });
  if (!res.ok) console.error('markError 기록 실패', await res.text());
}

// 채점·저장은 끝났는데 메일만 못 보낸 상태. status는 scored 그대로 두고 error_msg만 남긴다
// → getUnsentScored가 집어서 재채점 없이 발송만 다시 시도한다.
export const PERMANENT_TAG = '[발송불가]';

export async function markEmailFailed(
  env: Env,
  submissionId: string,
  errorMsg: string,
  permanent = false,
): Promise<void> {
  const res = await fetch(rest(env, `${TABLE}?id=eq.${submissionId}`), {
    method: 'PATCH',
    headers: headers(env),
    // 영구 실패는 태그를 붙여 재발송 큐에서 빼고, 사람이 볼 수 있게 남긴다.
    body: JSON.stringify({
      error_msg: `${permanent ? PERMANENT_TAG + ' ' : ''}메일 발송 실패: ${errorMsg}`.slice(0, 1000),
    }),
  });
  if (!res.ok) console.error('markEmailFailed 기록 실패', await res.text());
}

export async function clearEmailError(env: Env, submissionId: string): Promise<void> {
  const res = await fetch(rest(env, `${TABLE}?id=eq.${submissionId}`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({ error_msg: null }),
  });
  if (!res.ok) console.error('clearEmailError 실패', await res.text());
}

// cron: 채점은 끝났지만 메일이 안 나간 건 (status=scored + error_msg 있음)
export async function getUnsentScored(env: Env, limit: number): Promise<Submission[]> {
  const res = await fetch(
    rest(
      env,
      // error_msg가 [발송불가]로 시작하는 건은 재시도해도 소용없으므로 제외한다.
      `${TABLE}?status=eq.scored&error_msg=not.is.null&error_msg=not.like.${encodeURIComponent(PERMANENT_TAG + '%')}&email_html=not.is.null&order=scored_at.asc&limit=${limit}&select=*`,
    ),
    { headers: headers(env) },
  );
  await ok(res, 'getUnsentScored');
  return (await res.json()) as Submission[];
}

// cron: 채점 자체가 실패한 건 (status=error). 일시 장애로 죽은 건이 영원히 방치되던
// 문제 때문에 제한된 횟수만큼 자동 재큐잉한다.
export async function getErroredSubmissions(
  env: Env,
  limit: number,
): Promise<Array<{ id: string; error_msg: string | null }>> {
  const res = await fetch(
    rest(env, `${TABLE}?status=eq.error&order=created_at.asc&limit=${limit}&select=id,error_msg`),
    { headers: headers(env) },
  );
  await ok(res, 'getErroredSubmissions');
  return (await res.json()) as Array<{ id: string; error_msg: string | null }>;
}

// error → pending 으로 되돌린다. 카운터를 올려 error_msg에 남겨 무한 재시도를 막는다.
export async function requeueSubmission(
  env: Env,
  submissionId: string,
  nextCount: number,
): Promise<void> {
  const res = await fetch(rest(env, `${TABLE}?id=eq.${submissionId}&status=eq.error`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({
      status: 'pending',
      scored_at: null, // 즉시 다음 cron이 집도록
      error_msg: `[자동재시도 ${nextCount}회] 재채점 대기`,
    }),
  });
  if (!res.ok) console.error('requeueSubmission 실패', await res.text());
}

// 중복 제출 방어 — 같은 이메일·파트로 최근에 들어온 건이 있는지.
// (새로고침 후 재제출하면 중복 메일 + Claude 비용이 그대로 두 번 나갔다)
export async function findRecentSubmission(
  env: Env,
  email: string,
  partNumber: number,
  sinceIso: string,
): Promise<{ id: string; status: string } | null> {
  const res = await fetch(
    rest(
      env,
      `${TABLE}?part_number=eq.${partNumber}&created_at=gte.${sinceIso}&status=in.(pending,scored)&order=created_at.desc&limit=20&select=id,status,email`,
    ),
    { headers: headers(env) },
  );
  if (!res.ok) return null; // 조회 실패가 제출을 막아서는 안 된다
  const rows = (await res.json()) as Array<{ id: string; status: string; email: string }>;
  const want = email.trim().toLowerCase();
  return rows.find((r) => (r.email ?? '').trim().toLowerCase() === want) ?? null;
}
