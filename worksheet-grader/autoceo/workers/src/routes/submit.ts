// POST /api/worksheet/:part/submit — 파트 공용 제출 핸들러.
// :part = "part0".."part9" (또는 숫자). pending 저장 후 즉시 응답. 채점은 cron.
import type { Context } from 'hono';
import type { Env } from '../lib/types';
import { getPart } from '../parts/registry';
import { insertSubmission, findRecentSubmission } from '../lib/supabase';

// 실제로 학생 한 명이 주소에 U+FFFC(오브젝트 대체문자)가 박힌 채 등록돼,
// 채점은 다 되고 Resend만 422로 거절해서 결과를 영영 못 받은 일이 있었다.
// iOS/맥에서 리치텍스트를 붙여넣으면 눈에 안 보이는 문자가 섞여 들어온다.
// 보이지 않는 문자는 지우고, 그래도 ASCII가 아니면 거절한다.
const INVISIBLE = /[\u200B-\u200D\uFEFF\u2060\uFFFC\uFFFD\u00A0\u0000-\u001F\u007F]/g;
export function cleanEmail(raw: unknown): string {
  return String(raw ?? '').replace(INVISIBLE, '').trim().toLowerCase();
}
export function emailProblem(email: string): string | null {
  if (!email) return '이메일을 입력해주세요.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '이메일 형식을 확인해주세요.';
  // 비ASCII가 남아 있으면 메일 서버가 거절한다 — 여기서 막지 않으면 끝까지 모른다.
  if (!/^[\x21-\x7E]+$/.test(email)) return '이메일 주소에 사용할 수 없는 문자가 있어요. 직접 입력해주세요.';
  return null;
}



// 오타 주소는 채점까지 성공하고 Resend도 받아들여 status=scored가 되지만,
// 학생은 영영 메일을 못 받고 아무도 그 사실을 모른다. 흔한 오타만 걸러낸다.
const DOMAIN_TYPOS: Record<string, string> = {
  'naver.con': 'naver.com',
  'naver.co': 'naver.com',
  'navr.com': 'naver.com',
  'nave.com': 'naver.com',
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'hanmial.net': 'hanmail.net',
  'hanmail.com': 'hanmail.net',
  'daum.net.com': 'daum.net',
  'nate.con': 'nate.com',
};

// 같은 사람이 새로고침 후 다시 내면 중복 행 + 중복 메일 + Claude 비용이 두 번 나갔다.
const DUPLICATE_WINDOW_MIN = 10;

export async function submitWorksheet(c: Context<{ Bindings: Env }>) {
  const partParam = c.req.param('part') ?? '';
  const part = Number(String(partParam).replace(/^part/i, ''));
  const mod = getPart(part);
  if (!mod) return c.json({ success: false, message: '준비되지 않은 워크시트예요' }, 404);

  const body = await c.req.json().catch(() => null);
  const email = cleanEmail(body?.email);
  const problem = emailProblem(email);
  if (problem) return c.json({ success: false, message: problem }, 400);

  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  const suggest = DOMAIN_TYPOS[domain];
  if (suggest)
    return c.json(
      { success: false, message: `혹시 ${email.split('@')[0]}@${suggest} 아닌가요? 주소를 다시 확인해주세요` },
      400,
    );

  const v = mod.validate(body?.data);
  if (!v.ok) return c.json({ success: false, message: v.message }, 400);

  const since = new Date(Date.now() - DUPLICATE_WINDOW_MIN * 60 * 1000).toISOString();
  const recent = await findRecentSubmission(c.env, email, part, since);
  if (recent)
    return c.json({
      success: true,
      submissionId: recent.id,
      duplicate: true,
      message:
        recent.status === 'scored'
          ? '방금 제출하신 건의 검토 의견서가 이미 발송됐어요. 메일함을 확인해주세요.'
          : '이미 접수됐어요. 검토 의견서가 곧 메일로 도착합니다.',
    });

  try {
    const sub = await insertSubmission(c.env, {
      email,
      part_number: part,
      data: body.data,
      marketing_consent: Boolean(body?.marketingConsent),
    });
    return c.json({ success: true, submissionId: sub.id });
  } catch (err) {
    console.error('insertSubmission 실패', err);
    return c.json({ success: false, message: '잠시 후 다시 시도해주세요' }, 500);
  }
}
