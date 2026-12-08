// PART 2 — 「매장 운영 규정 제1호」 첨삭 이메일. 공용 부품(email/common) 재사용.
// 점수·등급 없음(첨삭기준서 §0-3). 결재는 PART 0 톤("같은 결정 ✓ / 다르게 봤어요")으로 시각화.
import type { Part2Data, Part2Feedback } from '../parts/part2';
import { PART2_CARDS, PART2_ARTICLES, computePart2Numbers } from '../content/part2-cards';
import {
  page, headerRow, h, infoTable, noteRow, beforeAfterCard, closingRow, scoreBox, badge,
  esc, MINT, MINT_BG, AMBER, AMBER_BG, SUB, INK, LINE, MONO,
} from './email/common';

function fmtDate(iso: string): string {
  const t = (iso || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : t || '시행일 미정';
}

export function buildPart2Email(data: Part2Data, fb: Part2Feedback): { subject: string; html: string } {
  const s4 = data.step4 ?? ({} as Part2Data['step4']);
  const salon = s4.salonName?.trim() || '우리 매장';
  const ceo = s4.ceoName?.trim() || '대표';
  const n = computePart2Numbers(data.step1);
  const subject = `[오토사장반] ${salon} 「매장 운영 규정 제1호」를 공포했어요`;
  const R: string[] = [];

  // ── 헤더 + 공포 인사
  R.push(headerRow('오토사장반 · PART 2', `${salon} 매장 운영 규정 제1호`));
  R.push(
    `<tr><td style="padding:2px 0 4px"><div style="font-size:14px;line-height:1.75;color:${INK}">` +
      `${esc(ceo)} 대표님, 「매장 운영 규정 제1호」를 <b>${esc(fmtDate(s4.effectiveDate))}</b>부로 공포했어요.<br>` +
      `직급과 연차에 관계없이 전 구성원에게 똑같이 적용해요.` +
      `</div></td></tr>`,
  );

  // ── 1) 되찾은 시간
  R.push(h('되찾은 시간', 'STEP 1 · 해방 시뮬레이터'));
  R.push(
    `<tr><td>` +
      infoTable([
        ['지금', `매뉴얼 없이 운영하면 연 ${n.hoursBefore.toLocaleString()}시간`],
        ['시행 후', `규정을 깔면 연 ${n.hoursAfter.toLocaleString()}시간`],
        ['되찾는 시간', `연 ${n.hoursSaved.toLocaleString()}시간 · 약 ${n.daysSaved}일`],
      ]) +
      `</td></tr>`,
  );
  R.push(
    `<tr><td style="padding-top:10px"><div style="background:${MINT_BG};border-radius:12px;padding:14px 16px">` +
      (n.under300
        ? `<div style="font-size:14px;line-height:1.7;color:${INK}">지금은 2호점까지 3년 정도 걸려요. 규정을 만들면 그 시간이 앞당겨져요.</div>`
        : `<div style="font-size:14px;line-height:1.7;color:${INK}">이 시간이면 1년에 매장 <b style="color:${MINT}">${n.newStoresPerYear}개</b>를 더 열 수 있어요.</div>`) +
      `<div style="margin-top:8px;font-size:13px;color:${SUB}">3년 후 <b style="color:${INK}">${n.reachableStores}호점</b> · 연 순익 <b style="color:${INK}">${n.annualProfit.toLocaleString()}만원</b> 기준</div>` +
      `</div></td></tr>`,
  );

  // ── 2) 규정 요약 (9개 조항) + 총평
  R.push(h('운영 규정 제1호', 'STEP 2 · 9개 조항'));
  const artRows = PART2_ARTICLES.map((meta) => {
    const a = data.articles?.find((x) => x.article === meta.article);
    const sub = [a?.assignee, a?.standard].map((v) => (v || '').trim()).filter(Boolean).join(' · ') || '—';
    const script = (a?.script || '').trim();
    return (
      `<tr>` +
      `<td width="52" style="padding:10px 12px;border-top:1px solid ${LINE};${MONO};font-weight:700;color:${MINT};font-size:13px;vertical-align:top">제${meta.article}조</td>` +
      `<td style="padding:10px 12px;border-top:1px solid ${LINE};vertical-align:top">` +
      `<div style="font-size:14px;font-weight:700;color:${INK}">${esc(meta.title)}</div>` +
      `<div style="margin-top:2px;font-size:12px;color:${SUB}">${esc(sub)}</div>` +
      (script ? `<div style="margin-top:4px;font-size:13px;color:#3a3f3d">“${esc(script)}”</div>` : '') +
      `</td></tr>`
    );
  }).join('');
  R.push(
    `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:12px;overflow:hidden">` +
      `<tr><td colspan="2" style="padding:9px 12px;background:${MINT_BG};font-size:12px;font-weight:700;color:${MINT}">${esc(salon)} · 시행일 ${esc(fmtDate(s4.effectiveDate))}</td></tr>` +
      artRows +
      `</table></td></tr>`,
  );
  if (fb.overall_comment?.trim()) R.push(noteRow(fb.overall_comment));

  // 잘 잡은 것 / 한 번 더 볼 것
  if (fb.well_done?.length || fb.to_improve?.length) {
    R.push(
      `<tr><td style="padding-top:12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
        `<td width="50%" style="vertical-align:top;padding-right:6px">${scoreBox('잘 잡은 조항', fb.well_done || [], MINT, MINT_BG)}</td>` +
        `<td width="50%" style="vertical-align:top;padding-left:6px">${scoreBox('한 번 더 볼 조항', fb.to_improve || [], AMBER, AMBER_BG)}</td>` +
        `</tr></table></td></tr>`,
    );
  }

  // ── 3) 결재 5건 (스캔 표 + 비포애프터)
  R.push(h('결재 결과', 'STEP 3 · 내 선택 vs 정답'));
  const scanRows = PART2_CARDS.map((card) => {
    const ap = data.approvals?.find((x) => x.cardId === card.id);
    const same = (ap?.choice ?? '') === card.answer;
    return (
      `<tr>` +
      `<td width="34" style="padding:9px 12px;border-top:1px solid ${LINE};${MONO};font-weight:700;color:${SUB}">${card.id}</td>` +
      `<td style="padding:9px 12px;border-top:1px solid ${LINE};font-size:13px;color:${INK}">${esc(card.situation)}</td>` +
      `<td style="padding:9px 12px;border-top:1px solid ${LINE};text-align:right;white-space:nowrap">${same ? badge('같은 결정 ✓', 'mint') : badge('다르게 봤어요', 'amber')}</td>` +
      `</tr>`
    );
  }).join('');
  R.push(
    `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:12px;overflow:hidden">` +
      `<tr><td style="padding:8px 12px;background:${MINT_BG};font-size:12px;font-weight:700;color:${MINT}">#</td>` +
      `<td style="padding:8px 12px;background:${MINT_BG};font-size:12px;font-weight:700;color:${MINT}">안건</td>` +
      `<td style="padding:8px 12px;background:${MINT_BG};font-size:12px;font-weight:700;color:${MINT};text-align:right">결재</td></tr>` +
      scanRows +
      `</table></td></tr>`,
  );
  for (const card of PART2_CARDS) {
    const ap = data.approvals?.find((x) => x.cardId === card.id);
    const cf = fb.approvals?.find((x) => x.card_id === card.id);
    const same = (ap?.choice ?? '') === card.answer;
    R.push(
      beforeAfterCard({
        tag: `결재 ${card.id} · ${card.situation}`,
        keyLine: cf?.key_line,
        before: { label: '내 선택', value: ap?.choice || '(미선택)' },
        after: { label: same ? '같은 결정' : '이렇게 봤어요', value: card.answer },
        same,
        commentary: cf?.commentary,
      }),
    );
  }

  // ── 4) 대표 선언
  if (s4.declaration?.trim()) {
    R.push(h('대표 선언', 'STEP 4 · 규정 공포'));
    R.push(
      `<tr><td><div style="background:${INK};border-radius:16px;padding:22px;text-align:center">` +
        `<div style="font-size:18px;font-weight:800;color:#fff;line-height:1.55">“${esc(s4.declaration.trim())}”</div>` +
        `<div style="margin-top:12px;font-size:13px;color:rgba(255,255,255,.72)">${esc(salon)} 대표 ${esc(ceo)}</div>` +
        signatureBlock(s4.signature, s4.signatureText, ceo) +
        `</div></td></tr>`,
    );
    if (fb.declaration_note?.trim()) R.push(noteRow(fb.declaration_note));
  }

  // ── 5) 오늘 할 일
  if (fb.today_actions?.length) {
    R.push(h('오늘 할 일', '바로 실행'));
    R.push(
      `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:12px;overflow:hidden">` +
        fb.today_actions
          .map(
            (t, i) =>
              `<tr><td width="34" style="padding:12px 12px;${i ? `border-top:1px solid ${LINE};` : ''}${MONO};font-weight:800;color:${MINT};font-size:15px;vertical-align:top">${i + 1}</td>` +
              `<td style="padding:12px 12px;${i ? `border-top:1px solid ${LINE};` : ''}font-size:14px;line-height:1.6;color:${INK}">${esc(t)}</td></tr>`,
          )
          .join('') +
        `</table></td></tr>`,
    );
  }

  // ── 마무리
  R.push(
    closingRow(
      fb.closing?.trim() || '',
      'PART 3 — CS (고객 응대)',
      `이 결과지는 ${ceo} 대표님이 만든 규정으로 만든 맞춤 첨삭이에요 · 오토사장반`,
    ),
  );

  return { subject, html: page(`${salon} 매장 운영 규정 제1호`, R) };
}

// 서명 이미지(data URL) 또는 타이핑 대체 서명을 문서 하단에 렌더링
function signatureBlock(signature: string | undefined, signatureText: string | undefined, ceo: string): string {
  const sig = (signature || '').trim();
  if (sig.startsWith('data:image')) {
    return (
      `<div style="margin-top:14px"><img src="${esc(sig)}" alt="대표 서명" ` +
      `style="max-width:180px;height:auto;background:#fff;border-radius:10px;padding:6px"></div>`
    );
  }
  const typed = (signatureText || '').trim() || ceo;
  return (
    `<div style="margin-top:14px;font-size:20px;color:#fff;` +
    `font-family:'Nanum Pen Script','Noto Sans KR',cursive">${esc(typed)} (인)</div>`
  );
}
