// POST /profile — 대표(수강생) 셀프 프로필 등록 (성함 + 소속사명).
// 페이지 접근이 구매자로 제한된다는 전제 → 결제자 사전확인 없이, 없으면 새로 만든다.
// 오토사장반은 단체 수강이 없으므로 개인(individual) 등록만 지원.
import type { Context } from 'hono';
import type { Env } from '../lib/types';
import { cleanEmail, emailProblem } from './submit';
import { getUserByEmail, updateProfile, createIndividualUser } from '../lib/supabase';

export async function profile(c: Context<{ Bindings: Env }>) {
  const body = await c.req.json().catch(() => null);
  if (!body?.email || !body.name) {
    return c.json({ success: false, message: '이메일과 성함이 필요합니다.' }, 400);
  }

  const email = cleanEmail(body.email);
  const problem = emailProblem(email);
  if (problem) return c.json({ success: false, message: problem }, 400);
  const name = String(body.name).trim().slice(0, 40);
  const salonName = String(body.salon_name ?? '')
    .trim()
    .slice(0, 60);
  // 알림톡 발송용 휴대폰. 숫자만 저장(하이픈 제거). 10~11자리만 허용.
  const phone = String(body.phone ?? '').replace(/[^0-9]/g, '');
  if (phone.length < 10 || phone.length > 11) {
    return c.json({ success: false, message: '휴대폰 번호를 정확히 입력해주세요.' }, 400);
  }
  const alimtalkConsent = Boolean(body.alimtalk_consent);
  if (!alimtalkConsent) {
    return c.json({ success: false, message: '알림톡 수신 동의가 필요합니다.' }, 400);
  }

  try {
    const user = await getUserByEmail(c.env, email);
    if (user) {
      await updateProfile(c.env, user.id, {
        name,
        salon_name: salonName,
        phone,
        alimtalk_consent: alimtalkConsent,
      });
    } else {
      await createIndividualUser(c.env, {
        email,
        name,
        salon_name: salonName,
        phone,
        alimtalk_consent: alimtalkConsent,
      });
    }
  } catch (err) {
    console.error('profile 등록 실패', err);
    return c.json({ success: false, message: '잠시 후 다시 시도해주세요' }, 500);
  }

  return c.json({ success: true, name, salonName });
}
