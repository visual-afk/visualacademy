// Supabase REST(PostgREST) 헬퍼. fetch만 사용. service_role 키 → RLS 우회.
import type {
  Env,
  User,
  Worksheet,
  Submission,
  Group,
  Feedback,
  ReferenceData,
  Lecture,
} from './types';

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
async function ok(res: Response, ctx: string) {
  if (!res.ok) throw new Error(`Supabase ${ctx} 실패 (${res.status}): ${await res.text()}`);
}


// ILIKE에서 `_`는 한 글자 와일드카드이고 encodeURIComponent가 이를 이스케이프하지 않는다.
// 그래서 a_b@x.com 조회가 기존 aXb@x.com 행에 걸려 남의 프로필을 덮어쓸 수 있었다.
// (visual__bb@naver.com 처럼 언더바가 든 주소가 실제로 쓰이고 있다)
// 인덱스를 살리려 조회는 ILIKE 그대로 두되, 돌려받은 행이 정말 그 주소인지 확인한다.
function pickExact<T>(rows: T[], emailOf: (r: T) => string, wanted: string): T | null {
  const want = wanted.trim().toLowerCase();
  return rows.find((r) => (emailOf(r) ?? '').trim().toLowerCase() === want) ?? null;
}

export async function getUserByEmail(env: Env, email: string): Promise<User | null> {
  const res = await fetch(rest(env, `users?email=ilike.${encodeURIComponent(email)}&limit=20`), {
    headers: headers(env),
  });
  await ok(res, 'getUserByEmail');
  return pickExact((await res.json()) as User[], (r) => r.email, email);
}

// 신규 개인 수강생 생성 (등록 페이지가 구매자 전용이므로 신뢰). 기본 수강기간 12개월.
export async function createIndividualUser(
  env: Env,
  fields: { email: string; name: string; salon_name: string },
): Promise<void> {
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const res = await fetch(rest(env, 'users'), {
    method: 'POST',
    headers: headers(env, { Prefer: 'return=minimal' }),
    body: JSON.stringify({
      email: fields.email,
      name: fields.name,
      salon_name: fields.salon_name,
      type: 'individual',
      expires_at: expires,
    }),
  });
  await ok(res, 'createIndividualUser');
}

// 학생 셀프 프로필 입력 (닉네임 + 살롱명) 저장
export async function updateProfile(
  env: Env,
  userId: string,
  fields: { name: string; salon_name: string },
): Promise<void> {
  const res = await fetch(rest(env, `users?id=eq.${userId}`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({ name: fields.name, salon_name: fields.salon_name }),
  });
  await ok(res, 'updateProfile');
}

export async function getGroup(env: Env, groupId: string): Promise<Group | null> {
  const res = await fetch(rest(env, `groups?id=eq.${groupId}&limit=1`), { headers: headers(env) });
  await ok(res, 'getGroup');
  return ((await res.json()) as Group[])[0] ?? null;
}

// 단체 등록: 원장 이메일로 group 조회
export async function getGroupByAdminEmail(env: Env, email: string): Promise<Group | null> {
  const res = await fetch(
    rest(env, `groups?admin_email=ilike.${encodeURIComponent(email)}&limit=20`),
    { headers: headers(env) },
  );
  await ok(res, 'getGroupByAdminEmail');
  return pickExact((await res.json()) as Group[], (r) => r.admin_email, email);
}

// 단체 등록: 원장 이메일로 group 조회, 없으면 즉시 생성(결제 내역 조회 없이 셀프 등록)
export async function getOrCreateGroupByAdminEmail(env: Env, email: string): Promise<Group> {
  const existing = await getGroupByAdminEmail(env, email);
  if (existing) return existing;
  const res = await fetch(rest(env, 'groups'), {
    method: 'POST',
    headers: headers(env, { Prefer: 'return=representation' }),
    body: JSON.stringify({
      name: email.split('@')[0] || '단체',
      admin_email: email,
      seat_count: 5,
    }),
  });
  await ok(res, 'createGroup');
  return ((await res.json()) as Group[])[0];
}

// 이미 등록된 단체 멤버(디자이너) 목록 — 원장이 현재 상태를 보고 편집
export async function listGroupMembers(
  env: Env,
  groupId: string,
): Promise<{ email: string; name: string | null }[]> {
  const res = await fetch(
    rest(env, `users?group_id=eq.${groupId}&type=eq.team_member&select=email,name&order=email.asc`),
    { headers: headers(env) },
  );
  await ok(res, 'listGroupMembers');
  return (await res.json()) as { email: string; name: string | null }[];
}

// 단체 멤버 일괄 등록(upsert) — email 충돌 시 기존 행 갱신
export async function upsertTeamMembers(
  env: Env,
  members: {
    email: string;
    name: string;
    salon_name: string;
    type: 'team_member';
    group_id: string;
    expires_at: string;
  }[],
): Promise<void> {
  const res = await fetch(rest(env, 'users?on_conflict=email'), {
    method: 'POST',
    headers: headers(env, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify(members),
  });
  await ok(res, 'upsertTeamMembers');
}


// 특정 강의 제출 수 (재제출 횟수 체크).
// status=error(서버 쪽 채점 실패)는 학생 잘못이 아니므로 횟수에서 뺀다 —
// 예전엔 서버가 3번 실패하면 그 학생은 그 강의에 영구히 잠겼다.
export async function countAttempts(
  env: Env,
  userId: string,
  part: number,
  lecture: number,
): Promise<number> {
  const res = await fetch(
    rest(
      env,
      `submissions?user_id=eq.${userId}&part=eq.${part}&lecture=eq.${lecture}&status=in.(pending,scored)&select=id`,
    ),
    { headers: headers(env, { Prefer: 'count=exact' }) },
  );
  await ok(res, 'countAttempts');
  const range = res.headers.get('content-range');
  if (range?.includes('/')) {
    const total = parseInt(range.split('/')[1], 10);
    if (!Number.isNaN(total)) return total;
  }
  return ((await res.json()) as unknown[]).length;
}

// 다음 회차 번호. (user_id, part, lecture, attempt)에 unique 제약이 있으므로
// 제한 체크용 countAttempts(error 제외)와 달리 여기서는 error 행까지 포함해 최대값+1을 쓴다.
export async function nextAttemptNo(
  env: Env,
  userId: string,
  part: number,
  lecture: number,
): Promise<number> {
  const res = await fetch(
    rest(
      env,
      `submissions?user_id=eq.${userId}&part=eq.${part}&lecture=eq.${lecture}&select=attempt&order=attempt.desc&limit=1`,
    ),
    { headers: headers(env) },
  );
  await ok(res, 'nextAttemptNo');
  const rows = (await res.json()) as { attempt: number }[];
  return (rows[0]?.attempt ?? 0) + 1;
}

// 2000클럽 진행: 채점 완료(scored)된 서로 다른 강의 키("part-lecture") 집합.
// 집합을 그대로 돌려주는 이유 — 재제출이면 지금 강의가 이미 들어 있으므로,
// 개수에 +1을 하면 진행수가 부풀려진다(예전 버그).
export async function getCompletedLectureKeys(env: Env, userId: string): Promise<Set<string>> {
  const res = await fetch(
    rest(env, `submissions?user_id=eq.${userId}&status=eq.scored&select=part,lecture`),
    { headers: headers(env) },
  );
  await ok(res, 'getCompletedLectureKeys');
  const rows = (await res.json()) as { part: number; lecture: number }[];
  return new Set(rows.map((r) => `${r.part}-${r.lecture}`));
}

// 준비된(콘텐츠 입력된) 강의 목록 — 위젯이 "준비중" 표시 판단에 사용
export async function getReadyLectures(
  env: Env,
): Promise<{ part: number; lecture: number }[]> {
  const res = await fetch(rest(env, 'worksheets?select=part,lecture&order=part.asc,lecture.asc'), {
    headers: headers(env),
  });
  await ok(res, 'getReadyLectures');
  return (await res.json()) as { part: number; lecture: number }[];
}

export async function getWorksheet(
  env: Env,
  part: number,
  lecture: number,
): Promise<Worksheet | null> {
  const res = await fetch(rest(env, `worksheets?part=eq.${part}&lecture=eq.${lecture}&limit=1`), {
    headers: headers(env),
  });
  await ok(res, 'getWorksheet');
  return ((await res.json()) as Worksheet[])[0] ?? null;
}

// 다음 강의 (다음예고용): 같은 파트 다음 강의 → 없으면 다음 파트 첫 강의
export async function getNextLecture(
  env: Env,
  part: number,
  lecture: number,
): Promise<Lecture | null> {
  const res = await fetch(
    rest(
      env,
      `lectures?or=(and(part.eq.${part},lecture.gt.${lecture}),part.gt.${part})&order=part.asc,lecture.asc&limit=1`,
    ),
    { headers: headers(env) },
  );
  await ok(res, 'getNextLecture');
  return ((await res.json()) as Lecture[])[0] ?? null;
}

// 참조 데이터 4종 (캐싱 블록 재료)
export async function getReferenceData(env: Env): Promise<ReferenceData> {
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
  ] as const)
    await ok(r, c);
  return {
    benchmarks: await b.json(),
    types: await t.json(),
    personas: await p.json(),
    lectures: await l.json(),
  };
}

// 이전 파트 답변들 (맥락 참조)
export async function getPreviousSubmissions(
  env: Env,
  userId: string,
  beforePart: number,
  beforeLecture: number,
): Promise<Submission[]> {
  const res = await fetch(
    rest(
      env,
      `submissions?user_id=eq.${userId}&status=eq.scored&order=part.asc,lecture.asc,attempt.asc&select=part,lecture,attempt,answers,score`,
    ),
    { headers: headers(env) },
  );
  await ok(res, 'getPreviousSubmissions');
  const rows = (await res.json()) as Submission[];
  return rows.filter(
    (s) => s.part < beforePart || (s.part === beforePart && s.lecture < beforeLecture),
  );
}

// cron: 채점 대상 제출 목록 (user 임베드).
// scored_at(=점유 시각)이 비었거나 cutoff보다 오래됨 = 미점유 또는 끊긴 작업(재시도 대상).
export async function getPendingSubmissions(
  env: Env,
  limit: number,
  staleCutoffIso: string,
): Promise<
  Array<{
    id: string;
    part: number;
    lecture: number;
    attempt: number;
    answers: Record<string, string>;
    users?: User;
  }>
> {
  const res = await fetch(
    rest(
      env,
      `submissions?status=eq.pending&or=(scored_at.is.null,scored_at.lt.${staleCutoffIso})&order=submitted_at.asc&limit=${limit}&select=id,part,lecture,attempt,answers,users(*)`,
    ),
    { headers: headers(env) },
  );
  await ok(res, 'getPendingSubmissions');
  return (await res.json()) as Array<{
    id: string;
    part: number;
    lecture: number;
    attempt: number;
    answers: Record<string, string>;
    users?: User;
  }>;
}

// cron: 제출 1건 점유(claim). scored_at에 현재 시각을 찍어 다른 cron의 중복 채점을 막는다.
// 끊긴 작업(scored_at < cutoff)도 다시 점유 가능 → 자동 재시도.
export async function claimSubmission(
  env: Env,
  id: string,
  staleCutoffIso: string,
): Promise<boolean> {
  const res = await fetch(
    rest(env, `submissions?id=eq.${id}&status=eq.pending&or=(scored_at.is.null,scored_at.lt.${staleCutoffIso})`),
    {
      method: 'PATCH',
      headers: headers(env, { Prefer: 'return=representation' }),
      body: JSON.stringify({ scored_at: new Date().toISOString() }),
    },
  );
  await ok(res, 'claimSubmission');
  return ((await res.json()) as unknown[]).length > 0;
}

export async function insertSubmission(
  env: Env,
  data: {
    user_id: string;
    part: number;
    lecture: number;
    attempt: number;
    answers: Record<string, string>;
  },
): Promise<Submission> {
  const res = await fetch(rest(env, 'submissions'), {
    method: 'POST',
    headers: headers(env, { Prefer: 'return=representation' }),
    body: JSON.stringify({ ...data, status: 'pending' }),
  });
  await ok(res, 'insertSubmission');
  return ((await res.json()) as Submission[])[0];
}

export async function markScored(
  env: Env,
  submissionId: string,
  fields: { score: number; feedback: Feedback; email_html: string },
): Promise<void> {
  const res = await fetch(rest(env, `submissions?id=eq.${submissionId}`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({
      ...fields,
      status: 'scored',
      error_msg: null, // claim 플래그(__processing__) 해제
      scored_at: new Date().toISOString(),
    }),
  });
  await ok(res, 'markScored');
}

// error_msg 앞에 붙는 자동재시도 카운터. 이게 없으면 재큐잉이 무한 루프가 된다.
export const RETRY_TAG = /^\[자동재시도 (\d+)회\]\s*/;
export function retryCountOf(errorMsg: string | null | undefined): number {
  return Number(RETRY_TAG.exec(errorMsg ?? '')?.[1] ?? 0);
}

async function getErrorMsg(env: Env, submissionId: string): Promise<string | null> {
  const res = await fetch(rest(env, `submissions?id=eq.${submissionId}&select=error_msg`), {
    headers: headers(env),
  });
  if (!res.ok) return null;
  return ((await res.json()) as { error_msg: string | null }[])[0]?.error_msg ?? null;
}

// 실패 기록. status=eq.pending 조건이 핵심 — 이게 없으면 채점을 마치고 저장까지 끝난
// 건(scored)을 메일 발송 실패 하나로 error로 덮어버리고, cron은 pending만 집으므로
// 그 제출은 영원히 재시도되지 않았다.
export async function markError(env: Env, submissionId: string, errorMsg: string): Promise<void> {
  // 재큐잉으로 붙은 카운터는 살려둔다 (새 에러 메시지가 덮어써 버리면 무한 재시도).
  const count = retryCountOf(await getErrorMsg(env, submissionId));
  const tag = count > 0 ? `[자동재시도 ${count}회] ` : '';
  const res = await fetch(rest(env, `submissions?id=eq.${submissionId}&status=eq.pending`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({ status: 'error', error_msg: (tag + errorMsg).slice(0, 1000) }),
  });
  if (!res.ok) console.error('markError 기록 실패', await res.text());
}

// cron: 채점 자체가 실패한 건 (status=error). 일시 장애(Claude 524 등)로 죽은 건이
// 영원히 방치되던 문제 때문에 제한된 횟수만큼 자동 재큐잉한다.
export async function getErroredSubmissions(
  env: Env,
  limit: number,
): Promise<Array<{ id: string; error_msg: string | null }>> {
  const res = await fetch(
    rest(env, `submissions?status=eq.error&order=submitted_at.asc&limit=${limit}&select=id,error_msg`),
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
  const res = await fetch(rest(env, `submissions?id=eq.${submissionId}&status=eq.error`), {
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

// 채점·저장은 끝났는데 메일만 못 보낸 상태. status는 scored 그대로 두고 error_msg만 남긴다
// → getUnsentScored가 집어서 재채점 없이 발송만 다시 시도한다.
export const PERMANENT_TAG = '[발송불가]';

export async function markEmailFailed(
  env: Env,
  submissionId: string,
  errorMsg: string,
  permanent = false,
): Promise<void> {
  const res = await fetch(rest(env, `submissions?id=eq.${submissionId}`), {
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
  const res = await fetch(rest(env, `submissions?id=eq.${submissionId}`), {
    method: 'PATCH',
    headers: headers(env),
    body: JSON.stringify({ error_msg: null }),
  });
  if (!res.ok) console.error('clearEmailError 기록 실패', await res.text());
}

// cron: 채점은 끝났지만 메일이 안 나간 건 (status=scored + error_msg 있음)
export async function getUnsentScored(
  env: Env,
  limit: number,
): Promise<
  Array<{
    id: string;
    part: number;
    lecture: number;
    attempt: number;
    score: number | null;
    email_html: string | null;
    users?: User;
  }>
> {
  const res = await fetch(
    rest(
      env,
      // error_msg가 [발송불가]로 시작하는 건은 재시도해도 소용없으므로 제외한다.
      `submissions?status=eq.scored&error_msg=not.is.null&error_msg=not.like.${encodeURIComponent(PERMANENT_TAG + '%')}&order=scored_at.asc&limit=${limit}&select=id,part,lecture,attempt,score,email_html,users(*)`,
    ),
    { headers: headers(env) },
  );
  await ok(res, 'getUnsentScored');
  return (await res.json()) as Array<{
    id: string;
    part: number;
    lecture: number;
    attempt: number;
    score: number | null;
    email_html: string | null;
    users?: User;
  }>;
}
