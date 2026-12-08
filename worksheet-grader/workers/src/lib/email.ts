// 풀버전 채점 이메일 HTML 생성. 첨부 2000plan-result-email-final.html 레이아웃 기준.
// 인라인 스타일만 사용 (이메일 클라이언트 호환).
import type { Worksheet, Feedback, User } from './types';

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// [[del]]..[[/del]] [[fix]]..[[/fix]] [[good]]..[[/good]] 마커 → 스타일 span
function renderMarked(text: string): string {
  return esc(text)
    .replace(/\[\[del\]\]([\s\S]*?)\[\[\/del\]\]/g, '<span style="text-decoration:line-through;color:#999">$1</span>')
    .replace(/\[\[fix\]\]([\s\S]*?)\[\[\/fix\]\]/g, '<span style="color:#e74c3c;font-weight:700">$1</span>')
    .replace(/\[\[good\]\]([\s\S]*?)\[\[\/good\]\]/g, '<span style="color:#0984e3;font-weight:700">$1</span>')
    .replace(/\n/g, '<br>');
}

const card = 'background:#f9f9f9;padding:16px;border-radius:8px;line-height:2.1;color:#333';
const blue = 'background:#f0f7ff;padding:16px;border-radius:8px;line-height:1.8;color:#333';
const redbox =
  'background:#fff5f5;padding:20px;border-left:3px solid #e74c3c;border-radius:0 8px 8px 0;line-height:2.0';
const h = '<p><strong>━━━ %s ━━━</strong></p>';

export function buildEmailHtml(opts: {
  user: User;
  worksheet: Worksheet;
  attempt: number;
  feedback: Feedback;
  clubDone: number;
  clubTotal: number;
  remainingAttempts: number;
}): string {
  const { user, worksheet, attempt, feedback, clubDone, clubTotal, remainingAttempts } = opts;
  // lecture가 0이면 파트 단위 워크시트 → "N강" 대신 "파트 N" 표기
  const unitLabel = worksheet.lecture ? `${worksheet.lecture}강` : `파트 ${worksheet.part}`;
  const title = worksheet.title || unitLabel;
  const who = `${user.salon_name ? esc(user.salon_name) + ' ' : ''}${esc(user.name || '회원')}`;
  const P: string[] = [];

  P.push(`<p>${who}님, ${esc(unitLabel)} 워크시트 채점이 완료되었습니다.</p>`);
  P.push('<p>입력하신 숫자와 답변을 바탕으로, <strong>빨간펜 이유경AI</strong>가 강의 내용에 맞춰 피드백을 정리했습니다.</p><br>');

  // ① 나의 현실 숫자
  if (feedback.reality_numbers?.length) {
    P.push(h.replace('%s', '나의 현실 숫자'));
    const lines = feedback.reality_numbers
      .map((r) => {
        const color = r.good ? '#0984e3' : '#d63031';
        return `- ${esc(r.label)}: <strong style="color:${color}">${esc(r.value)}</strong> (${esc(r.benchmark)} → ${esc(r.comparison)}) — ${esc(r.note)}`;
      })
      .join('<br>\n');
    P.push(`<p>${lines}</p><br>`);
  }

  // ② 유형 진단
  if (feedback.type_diagnosis?.length) {
    P.push(h.replace('%s', '내 유형 진단'));
    const lines = feedback.type_diagnosis
      .map(
        (t) =>
          `해당: <strong>${esc(t.name)}</strong> (${t.total}개 중 ${t.matched}개 해당 — ${esc(t.domain)})<br><span style="color:#555">${esc(t.note)}</span>`,
      )
      .join('<br><br>\n');
    P.push(`<p>${lines}</p><br>`);
  }

  // ③ 문항별 첨삭
  P.push(h.replace('%s', '문항별 첨삭'));
  P.push('<br>');
  for (const q of worksheet.questions) {
    const f = feedback.per_question?.find((p) => p.key === q.key);
    // 예전엔 여기서 조용히 continue 했다 → 키가 어긋나면 그 문항이 메일에서 통째로
    // 사라지는데 총점에는 반영돼 있어, 학생은 자기 답변 하나가 누락된 걸 알 수 없었다.
    if (!f) {
      console.warn('per_question 누락', { part: worksheet.part, lecture: worksheet.lecture, key: q.key });
      P.push(`<p><strong>${esc(q.q)}</strong></p>`);
      P.push(
        `<p style="${card}">이 문항의 첨삭을 불러오지 못했어요. 다시 제출하시면 새로 채점해 드립니다.</p>`,
      );
      P.push('<br>');
      continue;
    }
    P.push(`<p><strong>${esc(q.q)}</strong></p>`);
    P.push(`<p style="${card}"><strong>${esc(user.name || '회원')}님이 쓴 답변:</strong><br><br>${renderMarked(f.answer_marked)}</p>`);
    P.push(`<p style="${blue}"><strong>정답:</strong> ${esc(f.correct_point)}</p>`);
    const actions = (f.actions ?? [])
      .map((a, i) => `${['①', '②', '③', '④'][i] ?? '·'} ${esc(a)}`)
      .join('<br>');
    P.push(
      `<p style="${redbox}"><strong style="color:#e74c3c">빨간펜 이유경AI:</strong><br><br>` +
        `<strong>칭찬:</strong> ${esc(f.praise)}<br><br>` +
        `<strong>고칠 점:</strong> ${esc(f.fix)}<br><br>` +
        `<strong>내일 당장 해보세요:</strong><br>${actions}</p>`,
    );
    P.push('<br>');
  }

  // ④ 비슷한 인물
  if (feedback.similar_persona) {
    P.push(h.replace('%s', '나와 비슷한 교안 속 인물'));
    P.push(
      `<p>${esc(user.name || '회원')}님은 교안 속 <strong>${esc(feedback.similar_persona.name)}</strong>와(과) 가장 비슷해요.</p>` +
        `<p>${esc(feedback.similar_persona.comparison)}</p><br>`,
    );
  }

  // ⑤ 추천 강의
  if (feedback.recommended_lectures?.length) {
    P.push(h.replace('%s', '다시 들으면 좋을 강의'));
    const lines = feedback.recommended_lectures
      .map(
        (l, i) =>
          `<strong>${i + 1}순위: 파트${l.part}-${l.lecture}강 — ${esc(l.title)}</strong><br>→ ${esc(l.reason)}`,
      )
      .join('<br><br>\n');
    P.push(`<p>${lines}</p><br>`);
  }

  // ⑥ 이번 주 미션
  if (feedback.weekly_mission) {
    P.push(h.replace('%s', '이번 주 미션'));
    P.push(`<p><strong>${esc(feedback.weekly_mission.title)}</strong></p>`);
    const items = (feedback.weekly_mission.items ?? [])
      .map((it, i) => `${['①', '②', '③', '④'][i] ?? '·'} ${esc(it)}`)
      .join('<br>');
    P.push(`<p>${items}</p>`);
    P.push(`<p style="color:#555">${esc(feedback.weekly_mission.connection)}</p><br>`);
  }

  // ⑦ 다음 워크시트 예고
  if (feedback.next_worksheet_preview?.questions?.length) {
    P.push(h.replace('%s', '다음 워크시트 미리보기'));
    const qs = feedback.next_worksheet_preview.questions.map((q) => `- ${esc(q)}`).join('<br>');
    P.push(`<p>${qs}</p><br>`);
  }

  // ⑧ 전체 총평 — Claude가 매번 생성하는데 어디에도 안 쓰여서 버려지고 있었다.
  if (feedback.summary) {
    P.push(h.replace('%s', '전체 총평'));
    P.push(`<p style="${blue}">${renderMarked(feedback.summary)}</p><br>`);
  }

  // ⑨ 푸터
  P.push(
    `<p style="color:#999;font-size:13px">—<br>` +
      `남은 재제출 횟수: ${remainingAttempts}회<br>` +
      `수강 기간: ${esc(user.expires_at?.slice(0, 10))}까지<br>` +
      `2000클럽 진행: ${clubDone}/${clubTotal} 완료<br><br>` +
      `이 결과지는 ${esc(user.name || '회원')}님의 답변을 바탕으로 AI가 생성한 맞춤 피드백입니다.<br>` +
      `워크시트를 다시 제출하면 새로운 피드백을 받을 수 있어요.<br><br>` +
      `VISUAL ACADEMY · 2000플랜</p>`,
  );

  return `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>2000플랜 ${esc(unitLabel)} 채점 결과</title></head>
<body style="margin:0;padding:0;background:#fff;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:32px;max-width:640px">
<div style="font-size:16px;color:#222;line-height:1.9">
<p style="font-size:13px;color:#888;letter-spacing:1px">2000플랜 · 파트 ${worksheet.part} · ${esc(title)} · ${attempt}회차 · 총점 ${feedback.total_score}/${worksheet.max_score}</p>
${P.join('\n')}
</div></td></tr></table></body></html>`;
}
