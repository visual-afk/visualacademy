// 비주얼아카데미 사이트(온라인 강의 플레이어)에서 낸 워크시트 — 결과는 사이트 화면과 카카오 알림톡으로 받는다.
// 사이트가 site_members 에 회원 이메일을 올려 두면 이 서버는 그 주소로 메일을 보내지 않고,
// 채점이 끝났을 때 사이트(SITE_WEBHOOK_URL)에 알려 알림톡을 보내게 한다.
import type { Env } from './types';

// 이메일이 없는 사이트 회원에게 사이트가 붙이는 이름표 주소 — 실제로 메일이 가는 곳이 아니다
const SITE_DOMAIN = '@site.visualacademy.co.kr';

/** 받는 주소 중 사이트 회원(메일 안 보냄)인 것 — 조회가 실패하면 throw (호출부가 재시도 대기로 둔다) */
export async function siteMembers(env: Env, emails: string[]): Promise<Set<string>> {
  const list = emails.map((e) => e.trim().toLowerCase());
  const out = new Set(list.filter((e) => e.endsWith(SITE_DOMAIN)));
  const rest = list.filter((e) => !out.has(e));
  if (!rest.length) return out;
  const inList = rest.map((e) => `"${e.replace(/["\\]/g, '')}"`).join(',');
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/site_members?select=email&email=in.(${encodeURIComponent(inList)})`, {
    headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` },
  });
  if (!res.ok) throw new Error(`site_members 조회 실패 (${res.status}): ${await res.text()}`);
  for (const r of (await res.json()) as { email: string }[]) out.add(r.email.toLowerCase());
  return out;
}

/** 채점 끝 → 사이트에 알림 (사이트가 회원인지 보고 알림톡을 보낸다). 실패해도 채점 결과에는 영향 없음 */
export async function notifySite(env: Env, source: '2000plan' | 'autoceo', id: string): Promise<void> {
  if (!env.SITE_WEBHOOK_URL || !env.SITE_WEBHOOK_SECRET) return;
  try {
    const res = await fetch(env.SITE_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-worksheet-secret': env.SITE_WEBHOOK_SECRET },
      body: JSON.stringify({ source, id }),
    });
    if (!res.ok) console.error('사이트 알림 실패', id, res.status, await res.text().catch(() => ''));
  } catch (err) {
    console.error('사이트 알림 실패', id, err);
  }
}
