// POST /verify — 결제자 여부 + 만료 + 제출횟수 체크 + 문항 내려주기.
import type { Context } from 'hono';
import type { Env } from '../lib/types';
import { getUserByEmail, countAttempts, getWorksheet } from '../lib/supabase';

export async function verify(c: Context<{ Bindings: Env }>) {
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
    return c.json({
      verified: false,
      message: '아직 등록되지 않았어요. [내 정보 등록] 페이지에서 먼저 등록해 주세요.',
    });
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
  if (!worksheet) return c.json({ verified: false, message: '아직 준비되지 않은 강의입니다.' });

  // 채점 포인트(key_point)는 노출하지 않음. compare/steps는 위젯 렌더용이라 통과시킴.
  const questions = worksheet.questions.map((q) => ({
    key: q.key,
    q: q.q,
    type: q.type ?? 'text',
    unit: q.unit ?? '',
    placeholder: q.placeholder ?? '',
    min_len: q.min_len ?? 0,
    ...(q.compare ? { compare: q.compare } : {}),
    ...(q.steps ? { steps: q.steps, steps_title: q.steps_title ?? '' } : {}),
  }));

  return c.json({
    verified: true,
    name: user.name ?? '',
    salonName: user.salon_name ?? '',
    needsProfile: !user.name, // 닉네임 미설정 → 위젯이 프로필 입력 단계 표시
    attempts, // 지금까지 사용한 제출 횟수 (위젯이 maxAttempts와 비교)
    nextAttempt: attempts + 1,
    maxAttempts,
    title: worksheet.title ?? (lecture ? `${lecture}강` : `파트${part}`),
    questions,
  });
}
