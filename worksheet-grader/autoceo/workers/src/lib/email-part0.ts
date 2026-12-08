// PART 0 첨삭 이메일 HTML — 표·막대그래프·비포애프터·잘한것/개선점으로 직관화.
// 인라인 스타일 + 테이블 기반(이메일 클라이언트 호환). 줄글 최소화.
import type { Part0Data, Part0Feedback } from './types';
import { computePart0Numbers, artistsTargetSum } from './part0-calc';
import { PART0_CARDS } from '../content/part0-cards';

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
function nl(s: string): string {
  return esc(s).replace(/\n/g, '<br>');
}
function won(manwon: number): string {
  if (!isFinite(manwon)) return '-';
  const eok = Math.floor(manwon / 10000);
  const man = manwon % 10000;
  if (eok > 0) return man > 0 ? `${eok}억 ${man.toLocaleString()}만` : `${eok}억`;
  return `${manwon.toLocaleString()}만`;
}

const MINT = '#00C4AA';
const MINT_BG = '#EAFBF7';
const AMBER = '#E08A2B';
const AMBER_BG = '#FBF3E7';
const INK = '#1a1a1a';
const SUB = '#6b6b6b';
const LINE = '#E6EAE8';

const FONT =
  "font-family:'Noto Sans KR','Apple SD Gothic Neo',-apple-system,sans-serif";
const MONO = "font-family:'Montserrat','Noto Sans KR',sans-serif";

function h(title: string, kicker?: string): string {
  return (
    `<tr><td style="padding:30px 0 12px">` +
    (kicker ? `<div style="font-size:12px;font-weight:700;color:${MINT};letter-spacing:1px">${esc(kicker)}</div>` : '') +
    `<div style="font-size:19px;font-weight:800;color:${INK}">${esc(title)}</div></td></tr>`
  );
}

export function buildPart0Email(opts: {
  data: Part0Data;
  feedback: Part0Feedback;
}): { subject: string; html: string } {
  const { data, feedback } = opts;
  const s1 = data.step1;
  const s2 = data.step2;
  const n = computePart0Numbers(s1);
  const agency = s2.agencyName?.trim() || '무명';
  const ceo = s2.ceoName?.trim() || '대표';
  const subject = `[오토사장반] ${agency} 대표님의 소속사 설립 신고서`;

  const R: string[] = []; // 본문 행(tr)들

  // ── 헤더
  R.push(
    `<tr><td style="padding:4px 0 2px"><div style="font-size:12px;font-weight:700;color:${MINT};letter-spacing:1px">오토사장반 · PART 0</div>` +
      `<div style="font-size:24px;font-weight:900;color:${INK};margin-top:4px">${esc(ceo)} 대표님의 소속사 설립 신고서</div></td></tr>`,
  );

  // ── 1) 소속사 신고서 (표)
  R.push(h('소속사 설립 신고서', '01. 신고 내용'));
  R.push(
    `<tr><td>` +
      infoTable([
        ['소속사명', agency],
        ['대표이사', ceo],
        ...(s2.slogan?.trim() ? [['슬로건', s2.slogan.trim()] as [string, string]] : []),
      ]) +
      `</td></tr>`,
  );
  const artists = s2.artists ?? [];
  if (artists.length) {
    const rows = artists
      .map(
        (a, i) =>
          `<tr>` +
          `<td style="padding:9px 12px;border-top:1px solid ${LINE};font-weight:700;color:${INK}">${esc(a.name || `아티스트${i + 1}`)}</td>` +
          `<td style="padding:9px 12px;border-top:1px solid ${LINE};color:${SUB};font-size:13px">${esc((a.concepts ?? []).join('·') || '-')} · ${esc(a.service || '-')}</td>` +
          `<td style="padding:9px 12px;border-top:1px solid ${LINE};text-align:right;white-space:nowrap;${MONO};font-weight:700;color:${INK}">${esc(Number(a.targetRevenue).toLocaleString())}만</td>` +
          `</tr>`,
      )
      .join('');
    R.push(
      `<tr><td style="padding-top:8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:12px;overflow:hidden">` +
        `<tr><td colspan="3" style="padding:9px 12px;background:${MINT_BG};font-size:12px;font-weight:700;color:${MINT}">캐스팅 ${artists.length}명 · 총 목표매출 ${won(artistsTargetSum(data))}원</td></tr>` +
        rows +
        `</table></td></tr>`,
    );
  }
  if (feedback.casting_feedback?.length)
    R.push(bulletBox('캐스팅 체크', feedback.casting_feedback, MINT, MINT_BG));

  // ── 2) 5년 성장 그래프 (막대)
  R.push(h('5년 뒤 성장 그래프', '02. 김칫국 시뮬레이션'));
  const maxP = Math.max(n.monthlyProfit, n.profit2y, n.profit5y, 1);
  R.push(
    `<tr><td>` +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:14px">` +
      barRow('지금 · 1호점', n.monthlyProfit, maxP, false) +
      barRow('2년 뒤 · 2호점', n.profit2y, maxP, false) +
      barRow('5년 뒤 · 5호점', n.profit5y, maxP, true) +
      `<tr><td style="padding:10px 14px;border-top:1px solid ${LINE};font-size:12px;color:${SUB}">월 순이익 기준 · 투자금 회수 ${n.paybackMonths != null ? `<b style="color:${INK}">${n.paybackMonths}개월</b>` : '—'}</td></tr>` +
      `</table></td></tr>`,
  );
  if (feedback.growth_note?.trim())
    R.push(noteRow(feedback.growth_note));
  if (s1.vision5y?.trim() && feedback.vision_feedback?.trim()) {
    R.push(
      `<tr><td style="padding-top:10px"><div style="font-size:13px;color:${SUB}">5년 뒤 그림 — "${esc(s1.vision5y)}"</div></td></tr>`,
    );
    R.push(noteRow(feedback.vision_feedback));
  }

  // ── 3) 결재 리포트 (스캔 표 + 비포애프터)
  R.push(h('결재 리포트', '03. 내 판단 vs 대표님 판단'));
  // 스캔 표
  const scanRows = PART0_CARDS.map((card) => {
    const d = data.step3.decisions?.find((x) => x.cardId === card.id);
    const same = (d?.choice ?? '') === card.answer;
    const badge = same
      ? `<span style="display:inline-block;padding:3px 9px;border-radius:20px;background:${MINT_BG};color:${MINT};font-size:12px;font-weight:700">같은 결정 ✓</span>`
      : `<span style="display:inline-block;padding:3px 9px;border-radius:20px;background:${AMBER_BG};color:${AMBER};font-size:12px;font-weight:700">다르게 봤어요</span>`;
    return (
      `<tr>` +
      `<td style="padding:9px 12px;border-top:1px solid ${LINE};${MONO};font-weight:700;color:${SUB}">${String(card.id).padStart(2, '0')}</td>` +
      `<td style="padding:9px 12px;border-top:1px solid ${LINE};font-size:13px;color:${INK}">${esc(d?.choice || '—')}</td>` +
      `<td style="padding:9px 12px;border-top:1px solid ${LINE};text-align:right">${badge}</td>` +
      `</tr>`
    );
  }).join('');
  R.push(
    `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:12px;overflow:hidden">` +
      `<tr><td style="padding:8px 12px;background:${MINT_BG};font-size:12px;font-weight:700;color:${MINT}">#</td><td style="padding:8px 12px;background:${MINT_BG};font-size:12px;font-weight:700;color:${MINT}">내 결정</td><td style="padding:8px 12px;background:${MINT_BG};font-size:12px;font-weight:700;color:${MINT};text-align:right">대표님 판단</td></tr>` +
      scanRows +
      `</table></td></tr>`,
  );
  // 카드별 비포애프터
  for (const card of PART0_CARDS) {
    const d = data.step3.decisions?.find((x) => x.cardId === card.id);
    const fb = feedback.decision_feedback?.find((x) => x.card_id === card.id);
    const same = (d?.choice ?? '') === card.answer;
    R.push(
      `<tr><td style="padding-top:16px">` +
        `<div style="border:1px solid ${LINE};border-radius:14px;overflow:hidden">` +
        // 상황 + 핵심 한 줄
        `<div style="padding:13px 15px;background:#FAFBFB">` +
        `<div style="font-size:12px;font-weight:700;color:${SUB}">카드 ${String(card.id).padStart(2, '0')} · ${esc(card.situation)}</div>` +
        (fb?.key_line?.trim()
          ? `<div style="margin-top:6px;font-size:15px;font-weight:800;color:${INK}">${esc(fb.key_line)}</div>`
          : '') +
        `</div>` +
        // 비포애프터 2열
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
        `<td width="50%" style="padding:12px 15px;border-top:1px solid ${LINE};vertical-align:top">` +
        `<div style="font-size:11px;font-weight:700;color:${SUB}">내 판단</div>` +
        `<div style="margin-top:3px;font-size:14px;font-weight:700;color:${INK}">${esc(d?.choice || '—')}</div></td>` +
        `<td width="50%" style="padding:12px 15px;border-top:1px solid ${LINE};border-left:1px solid ${LINE};vertical-align:top;background:${same ? MINT_BG : AMBER_BG}">` +
        `<div style="font-size:11px;font-weight:700;color:${same ? MINT : AMBER}">대표님 판단</div>` +
        `<div style="margin-top:3px;font-size:14px;font-weight:700;color:${INK}">${esc(card.answer)}</div></td>` +
        `</tr></table>` +
        // 해설 (짧게)
        (fb?.commentary?.trim()
          ? `<div style="padding:13px 15px;border-top:1px solid ${LINE};font-size:14px;line-height:1.75;color:#3a3f3d">${nl(fb.commentary)}</div>`
          : '') +
        `</div></td></tr>`,
    );
  }

  // ── 4) 잘한 것 / 한 번 더 볼 것 (2박스)
  if (feedback.well_done?.length || feedback.to_improve?.length) {
    R.push(h('한눈에 정리', '04. 잘한 것 · 더 볼 것'));
    R.push(
      `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
        `<td width="50%" style="vertical-align:top;padding-right:6px">${scoreBox('✅ 잘 잡은 것', feedback.well_done || [], MINT, MINT_BG)}</td>` +
        `<td width="50%" style="vertical-align:top;padding-left:6px">${scoreBox('🔍 한 번 더 볼 것', feedback.to_improve || [], AMBER, AMBER_BG)}</td>` +
        `</tr></table></td></tr>`,
    );
  }

  // ── 5) 대표님의 한 마디
  if (data.step4.statement?.trim()) {
    R.push(h('대표님의 한 마디', '05. 정체성 선언'));
    R.push(
      `<tr><td><div style="background:${INK};border-radius:16px;padding:22px;text-align:center">` +
        `<div style="font-size:19px;font-weight:800;color:#fff;line-height:1.5">"나는 <span style="color:${MINT}">${esc(data.step4.statement)}</span>을(를)<br>하는 사람이다."</div></div></td></tr>`,
    );
    if (feedback.statement_feedback?.trim()) R.push(noteRow(feedback.statement_feedback));
  }

  // ── 마무리
  R.push(
    `<tr><td style="padding-top:26px"><div style="border-top:1px solid ${LINE};padding-top:18px">` +
      (feedback.closing?.trim() ? `<div style="font-size:14px;line-height:1.8;color:${INK}">${nl(feedback.closing)}</div>` : '') +
      `<div style="margin-top:14px;padding:14px 16px;background:${MINT_BG};border-radius:12px">` +
      `<span style="font-size:12px;font-weight:700;color:${MINT}">다음 단원</span><br>` +
      `<span style="font-size:15px;font-weight:800;color:${INK}">PART 1 — 오토사장의 역할</span></div>` +
      `<div style="margin-top:16px;font-size:12px;color:${SUB}">이 결과지는 ${esc(ceo)} 대표님의 답변으로 만든 맞춤 첨삭이에요 · 오토사장반</div>` +
      `</div></td></tr>`,
  );

  const html =
    `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">` +
    `<title>${esc(agency)} 소속사 설립 신고서</title></head>` +
    `<body style="margin:0;padding:0;background:#EEF2F1;${FONT}">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F1"><tr><td align="center" style="padding:24px 12px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:18px;padding:26px 22px 34px">` +
    R.join('\n') +
    `</table></td></tr></table></body></html>`;

  return { subject, html };
}

// ── 부품들 ──────────────────────────────────────────
function infoTable(rows: [string, string][]): string {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:12px;overflow:hidden">` +
    rows
      .map(
        ([k, v], i) =>
          `<tr><td width="86" style="padding:11px 12px;${i ? `border-top:1px solid ${LINE};` : ''}background:#FAFBFB;font-size:13px;font-weight:700;color:${SUB}">${esc(k)}</td>` +
          `<td style="padding:11px 12px;${i ? `border-top:1px solid ${LINE};` : ''}font-size:14px;font-weight:600;color:${INK}">${esc(v)}</td></tr>`,
      )
      .join('') +
    `</table>`
  );
}

function barRow(label: string, value: number, max: number, hi: boolean): string {
  const pct = Math.max(6, Math.round((value / max) * 100));
  return (
    `<tr><td style="padding:11px 14px 4px">` +
    `<div style="font-size:12px;font-weight:700;color:${hi ? MINT : SUB}">${esc(label)}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:5px"><tr>` +
    `<td style="padding:0"><div style="background:#EEF2F1;border-radius:8px;height:22px">` +
    `<div style="width:${pct}%;background:${hi ? MINT : '#9AD8CC'};height:22px;border-radius:8px"></div></div></td>` +
    `<td width="96" style="padding-left:10px;text-align:right;white-space:nowrap;${MONO};font-weight:${hi ? 800 : 700};font-size:${hi ? 16 : 14}px;color:${hi ? MINT : INK}">${won(value)}원</td>` +
    `</tr></table></td></tr>`
  );
}

function noteRow(text: string): string {
  return (
    `<tr><td style="padding-top:8px"><div style="border-left:3px solid ${MINT};background:${MINT_BG};border-radius:0 10px 10px 0;padding:12px 14px;font-size:14px;line-height:1.75;color:${INK}">${nl(text)}</div></td></tr>`
  );
}

function bulletBox(title: string, items: string[], color: string, bg: string): string {
  return (
    `<tr><td style="padding-top:10px"><div style="background:${bg};border-radius:12px;padding:13px 15px">` +
    `<div style="font-size:12px;font-weight:700;color:${color};margin-bottom:6px">${esc(title)}</div>` +
    items.map((it) => `<div style="font-size:13px;line-height:1.7;color:${INK}">· ${nl(it)}</div>`).join('') +
    `</div></td></tr>`
  );
}

function scoreBox(title: string, items: string[], color: string, bg: string): string {
  return (
    `<div style="background:${bg};border-radius:14px;padding:15px 14px;min-height:96px">` +
    `<div style="font-size:13px;font-weight:800;color:${color};margin-bottom:8px">${esc(title)}</div>` +
    (items.length
      ? items
          .map(
            (it) =>
              `<div style="font-size:13px;line-height:1.65;color:${INK};margin-bottom:7px">${nl(it)}</div>`,
          )
          .join('')
      : `<div style="font-size:13px;color:${SUB}">—</div>`) +
    `</div>`
  );
}
