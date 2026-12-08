// Resend 이메일 발송.
import type { Env } from './types';
import { siteMembers } from './site';

// Resend가 4xx(429 제외)로 거절한 건 재시도해도 절대 성공하지 않는다.
// 예: 주소에 비ASCII 문자가 섞여 422 validation_error → 매분 재시도만 반복되고
// 학생은 영영 못 받는다. 영구 실패는 따로 표시해 사람이 보게 한다.
export class PermanentSendError extends Error {
  readonly permanent = true;
}

export async function sendEmail(
  env: Env,
  opts: { to: string | string[]; subject: string; html: string; cc?: string[] },
): Promise<void> {
  // 사이트 회원은 결과를 사이트·알림톡으로 받는다 — 그 주소는 빼고 보낸다 (lib/site.ts)
  const all = Array.isArray(opts.to) ? opts.to : [opts.to];
  const skip = await siteMembers(env, all);
  const to = all.filter((e) => !skip.has(e.trim().toLowerCase()));
  if (!to.length) return;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.FROM_EMAIL,
      to,
      cc: opts.cc,
      subject: opts.subject,
      html: opts.html,
    }),
  });

  if (!res.ok) {
    const msg = `Resend 발송 실패 (${res.status}): ${await res.text()}`;
    if (res.status >= 400 && res.status < 500 && res.status !== 429) {
      throw new PermanentSendError(msg);
    }
    throw new Error(msg);
  }
}
