// POST /profile — 학생 셀프 프로필 등록 (닉네임 + 살롱명).
// 페이지 접근이 구매자로 제한된다는 전제 → 결제자 사전등록 확인 없이, 없으면 새로 만든다.
import type { Context } from 'hono';
import type { Env } from '../lib/types';
import { getUserByEmail, updateProfile, createIndividualUser } from '../lib/supabase';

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


export async function profile(c: Context<{ Bindings: Env }>) {
  const body = await c.req.json().catch(() => null);
  if (!body?.email || !body.name) {
    return c.json({ success: false, message: '이메일과 닉네임이 필요합니다.' }, 400);
  }

  const email = cleanEmail(body.email);
  const problem = emailProblem(email);
  if (problem) return c.json({ success: false, message: problem }, 400);
  const name = String(body.name).trim().slice(0, 40);
  const salonName = String(body.salon_name ?? '')
    .trim()
    .slice(0, 60);

  const user = await getUserByEmail(c.env, email);
  if (user) {
    // 기존 회원(개인·단체 무관): 닉네임/살롱만 갱신. type·group_id·만료일은 보존.
    await updateProfile(c.env, user.id, { name, salon_name: salonName });
  } else {
    // 신규: 개인으로 생성 (기본 12개월은 createIndividualUser 내부에서 부여)
    await createIndividualUser(c.env, { email, name, salon_name: salonName });
  }

  return c.json({ success: true, name, salonName });
}
