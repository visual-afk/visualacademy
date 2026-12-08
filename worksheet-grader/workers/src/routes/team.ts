// POST /team/lookup, /team/register — 단체(기업) 좌석 셀프 프로비저닝.
// 보안: 좌석 수는 성연이 결제 시 groups에 사전생성 → 원장은 자기 좌석 수만큼만 등록 가능.
import type { Context } from 'hono';
import type { Env } from '../lib/types';
import { getOrCreateGroupByAdminEmail, listGroupMembers, upsertTeamMembers } from '../lib/supabase';

// 원장 이메일로 단체 조회 → 좌석 수 + 기존 멤버 회신 (결제 내역 조회 없이 셀프 등록)
export async function teamLookup(c: Context<{ Bindings: Env }>) {
  const body = await c.req.json().catch(() => null);
  if (!body?.email) return c.json({ found: false, message: '원장 이메일이 필요합니다.' }, 400);

  const email = String(body.email).trim();
  const group = await getOrCreateGroupByAdminEmail(c.env, email);
  if (group.expires_at && new Date(group.expires_at).getTime() < Date.now())
    return c.json({ found: false, message: '수강 기간이 만료된 단체입니다.' });

  const members = await listGroupMembers(c.env, group.id);
  return c.json({
    found: true,
    groupName: group.name,
    seatCount: group.seat_count,
    members, // [{email, name}] 기존 등록분 (없으면 빈 배열)
  });
}

// 디자이너 이메일+닉네임 일괄 등록 (좌석 수 초과 차단)
export async function teamRegister(c: Context<{ Bindings: Env }>) {
  const body = await c.req.json().catch(() => null);
  if (!body?.email || !Array.isArray(body.members))
    return c.json({ success: false, message: '원장 이메일과 멤버 목록이 필요합니다.' }, 400);

  const adminEmail = String(body.email).trim();
  const group = await getOrCreateGroupByAdminEmail(c.env, adminEmail);
  if (group.expires_at && new Date(group.expires_at).getTime() < Date.now())
    return c.json({ success: false, message: '수강 기간이 만료된 단체입니다.' }, 403);

  // 정제 + 검증 (빈 줄은 건너뜀)
  const seen = new Set<string>();
  const rows: { email: string; name: string }[] = [];
  for (const m of body.members) {
    const e = String(m?.email ?? '')
      .trim()
      .toLowerCase();
    const n = String(m?.name ?? '')
      .trim()
      .slice(0, 40);
    if (!e) continue;
    if (e.indexOf('@') < 0)
      return c.json({ success: false, message: `이메일 형식이 올바르지 않아요: ${e}` }, 400);
    if (!n) return c.json({ success: false, message: `'${e}'의 닉네임을 입력해 주세요.` }, 400);
    if (seen.has(e)) return c.json({ success: false, message: `이메일이 중복돼요: ${e}` }, 400);
    seen.add(e);
    rows.push({ email: e, name: n });
  }
  if (rows.length === 0)
    return c.json({ success: false, message: '최소 1명의 디자이너를 입력해 주세요.' }, 400);
  if (rows.length > group.seat_count)
    return c.json(
      {
        success: false,
        message: `좌석은 ${group.seat_count}개인데 ${rows.length}명을 입력하셨어요.`,
      },
      400,
    );

  // 멤버는 group 만료일을 상속 (group.expires_at 없으면 12개월 기본)
  const expiresAt =
    group.expires_at ?? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const users = rows.map((r) => ({
    email: r.email,
    name: r.name,
    salon_name: group.name, // 매장명 자동 상속
    type: 'team_member' as const,
    group_id: group.id,
    expires_at: expiresAt,
  }));

  try {
    await upsertTeamMembers(c.env, users);
  } catch (err) {
    console.error('upsertTeamMembers 실패', err);
    return c.json({ success: false, message: '저장 중 오류가 발생했어요. 다시 시도해 주세요.' }, 500);
  }

  return c.json({ success: true, count: rows.length, groupName: group.name });
}
