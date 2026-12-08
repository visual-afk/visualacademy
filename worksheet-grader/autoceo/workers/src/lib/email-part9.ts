// PART 9 — 100일 전속계약서 첨삭 이메일. 공용 부품(email/common) 재사용.
// 점수·등급 노출 없음(HIDE letter grade, 긍정 프레이밍). "내 판단 → 강의 정답" 병렬.
import type { Part9Data, Part9Feedback } from '../parts/part9';
import { PART9_CASES, PART9_MIKKURAJI, computePart9Numbers } from '../content/part9-cards';
import {
  page, headerRow, h, infoTable, noteRow, beforeAfterCard, closingRow,
  esc, won, MINT, MINT_BG, INK, SUB, LINE, findById,} from './email/common';

// 'YYYY-MM-DD' → 'YYYY.MM.DD (요일)'
function fmtDate(iso: string | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
  if (isNaN(d.getTime())) return esc(iso);
  const w = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} (${w})`;
}

// 가장 가까운(오늘 이후) 개입일. 없으면 첫 개입일.
function nearestMilestone(
  ms: Array<{ day: number; date: string; action: string }> | undefined,
): { day: number; date: string; action: string } | null {
  if (!ms || !ms.length) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const future = ms
    .filter((m) => m.date)
    .map((m) => ({ m, t: new Date(m.date + 'T00:00:00').getTime() }))
    .filter((x) => !isNaN(x.t) && x.t >= today.getTime())
    .sort((a, b) => a.t - b.t);
  return future.length ? future[0].m : ms[0];
}

export function buildPart9Email(data: Part9Data, fb: Part9Feedback): { subject: string; html: string } {
  const name = data.respondent?.name?.trim() || '대표';
  const s1 = data.step1;
  const s2 = data.step2;
  const s4 = data.step4;
  const artist = s1?.artistName?.trim() || '신입 아티스트';
  const n = computePart9Numbers({
    currentRevenue: s2?.currentRevenue ?? s1?.currentRevenue,
    profitShareRate: s2?.profitShareRate,
    newcomerCount: s2?.newcomerCount,
  });
  const subject = '[비주얼살롱] 100일 전속계약서를 보냈어요';
  const R: string[] = [];

  R.push(headerRow('오토사장반 · PART 9', `${name} 대표님의 100일 전속계약서`));

  // ── 요약 카드 (등급 숨김, 긍정 프레이밍) ──
  R.push(h('한눈에 보기', '요약'));
  R.push(
    `<tr><td>` +
      infoTable([
        ['소속 아티스트', artist],
        ['진단 결과', `미꾸라지 ${(s1?.mikkuraji ?? []).length}종`],
        [
          '100일 후 예상',
          n.projectedRevenue > 0 ? `월 ${won(n.projectedRevenue)}원 (지금보다 +${won(n.increase)}원)` : '—',
        ],
      ]) +
      `</td></tr>`,
  );
  if (fb.summary?.trim()) R.push(noteRow(fb.summary));

  // ── STEP 1 미꾸라지 진단 첨삭 ──
  R.push(h('미꾸라지 진단', 'STEP 1'));
  const checked = (s1?.mikkuraji ?? []).map((id) => PART9_MIKKURAJI.find((m) => m.id === id)?.name || id);
  if (checked.length) {
    R.push(
      `<tr><td style="padding-bottom:6px">` +
        checked
          .map(
            (c) =>
              `<span style="display:inline-block;margin:0 6px 6px 0;padding:6px 14px;border-radius:20px;background:${MINT_BG};color:${MINT};font-size:14px;font-weight:800">${esc(c)}</span>`,
          )
          .join('') +
        `</td></tr>`,
    );
  }
  if (fb.diagnosis_comment?.trim()) R.push(noteRow(fb.diagnosis_comment));

  // ── STEP 2 비전 문장 첨삭 ──
  if (s2?.visionSentence?.trim() || fb.vision_comment?.trim()) {
    R.push(h('비전 문장', 'STEP 2'));
    if (s2?.visionSentence?.trim()) {
      R.push(
        `<tr><td><div style="border:1px dashed ${MINT};border-radius:12px;padding:14px 16px;font-size:15px;font-weight:700;color:${INK};text-align:center">${esc(s2.visionSentence.trim())}</div></td></tr>`,
      );
    }
    if (fb.vision_comment?.trim()) R.push(noteRow(fb.vision_comment));
  }

  // ── STEP 3 판단 시험 (CASE 5개 개별) ──
  R.push(h('판단 시험', 'STEP 3'));
  PART9_CASES.forEach((card) => {
    const ans = data.step3?.answers?.find((x) => x.case_id === card.id);
    const mine = ans?.choice || '(미선택)';
    const same = mine === card.answer;
    const cf = findById(fb.case_feedback, (x) => x.case_id, card.id, 'part9.case_feedback');
    R.push(
      beforeAfterCard({
        tag: `${card.no} · ${card.situation}`,
        keyLine: cf?.key_line,
        before: { label: '내 판단', value: mine },
        after: { label: '강의 정답', value: card.answer },
        same,
        commentary: cf?.commentary,
      }),
    );
  });

  // ── STEP 4 계약서 설계 검수 ──
  R.push(h('계약서 설계', 'STEP 4'));
  const ch = s4?.challenge;
  if (ch) {
    R.push(
      `<tr><td>` +
        infoTable([
          ['챌린지', ch.type || '-'],
          ['선입금', ch.deposit != null ? `${ch.deposit}만원` : '-'],
          ['아웃 조건', ch.outCondition != null ? `${ch.outCondition}회` : '-'],
          ['몰수금', ch.forfeitUse || '-'],
        ]) +
        `</td></tr>`,
    );
  }
  const ms = s4?.milestones ?? [];
  if (ms.length) {
    R.push(
      `<tr><td style="padding-top:10px">` +
        infoTable(ms.map((m) => [`${m.day}일차`, `${fmtDate(m.date)} · ${m.action}`] as [string, string])) +
        `</td></tr>`,
    );
  }
  if (fb.contract_review?.trim()) R.push(noteRow(fb.contract_review));

  // 대표 서명 (canvas 이미지 또는 타이핑 fallback)
  const sig = s4?.signature?.trim();
  if (sig) {
    R.push(h('대표 서명', ''));
    if (sig.startsWith('data:image')) {
      R.push(
        `<tr><td><div style="border:1px solid ${LINE};border-radius:12px;padding:12px;text-align:center;background:#fff">` +
          `<img src="${sig}" alt="대표 서명" style="max-width:280px;width:100%;height:auto"></div></td></tr>`,
      );
    } else {
      R.push(
        `<tr><td><div style="border:1px solid ${LINE};border-radius:12px;padding:16px;text-align:center;font-size:22px;font-weight:800;color:${INK}">${esc(sig)}</div></td></tr>`,
      );
    }
  }

  // ── 다음 개입일 안내 (가장 가까운 개입일) ──
  R.push(h('다음 개입일', '안내'));
  const nm = nearestMilestone(ms);
  if (nm) {
    R.push(
      `<tr><td><div style="background:${MINT_BG};border-radius:12px;padding:14px 16px">` +
        `<div style="font-size:17px;font-weight:800;color:${INK}">${esc(fmtDate(nm.date))}</div>` +
        `<div style="font-size:14px;color:${SUB};margin-top:4px">${nm.day}일차 · ${esc(nm.action)}</div></div></td></tr>`,
    );
  }
  if (fb.next_intervention?.trim()) R.push(noteRow(fb.next_intervention));

  R.push(
    closingRow(
      fb.closing || '',
      '100일의 질주 — 오늘이 스타트라인이에요',
      `이 계약서는 ${name} 대표님의 답변으로 만든 맞춤 첨삭이에요 · 오토사장반`,
    ),
  );

  return { subject, html: page(`${name} 대표님의 100일 전속계약서`, R) };
}
