// PART 5 — 시그니처 진단(오각형) 리포트 이메일. 공용 부품(email/common) 재사용.
// 오각형 레이더는 서버에서 문자열 인라인 SVG로 그려서 임베드해요(이미지 파일 없음).
import type { Part5Data, Part5Feedback } from '../parts/part5';
import {
  PART5_AXES, PART5_AXIS_LABELS, gradeForTotal, lowestTwoAxisKeys, computePart5Numbers,
  type Part5AxisKey,
} from '../content/part5-cards';
import {
  page, headerRow, h, infoTable, noteRow, bulletBox, scoreBox, closingRow,
  barRow, barChartRow,
  esc, won, MINT, MINT_BG, AMBER, AMBER_BG, SUB, INK, LINE,
} from './email/common';

const RED = '#E63946';

// ── 오각형(정오각형 레이더) 인라인 SVG. values 1~5, lowIdx는 빨강 강조 ──
export function pentagonSvg(values: number[], labels: string[], lowIdx: number[] = []): string {
  const CX = 130, CY = 138, R = 84, N = 5;
  const ang = (i: number) => (-90 + (360 / N) * i) * (Math.PI / 180);
  const ptAt = (i: number, r: number): [number, number] => [
    +(CX + r * Math.cos(ang(i))).toFixed(1),
    +(CY + r * Math.sin(ang(i))).toFixed(1),
  ];
  const poly = (r: number, mul: (i: number) => number = () => 1) =>
    Array.from({ length: N }, (_, i) => ptAt(i, r * mul(i)).join(',')).join(' ');

  // 격자 (1~5 링)
  let grid = '';
  for (let ring = 1; ring <= 5; ring++) {
    grid += `<polygon points="${poly((R * ring) / 5)}" fill="none" stroke="${LINE}" stroke-width="1"/>`;
  }
  // 축선
  let axes = '';
  for (let i = 0; i < N; i++) {
    const [x, y] = ptAt(i, R);
    axes += `<line x1="${CX}" y1="${CY}" x2="${x}" y2="${y}" stroke="${LINE}" stroke-width="1"/>`;
  }
  // 값 다각형
  const valPts = poly(R, (i) => Math.max(0, Math.min(5, values[i] || 0)) / 5);
  const area = `<polygon points="${valPts}" fill="${MINT}" fill-opacity="0.25" stroke="${MINT}" stroke-width="2" stroke-linejoin="round"/>`;
  // 꼭짓점 점 (최저 2개는 빨강)
  let dots = '';
  for (let i = 0; i < N; i++) {
    const [x, y] = ptAt(i, (R * Math.max(0, Math.min(5, values[i] || 0))) / 5);
    const low = lowIdx.includes(i);
    dots += `<circle cx="${x}" cy="${y}" r="${low ? 5 : 4}" fill="${low ? RED : MINT}"/>`;
  }
  // 라벨 + 점수
  let text = '';
  for (let i = 0; i < N; i++) {
    const [lx, ly] = ptAt(i, R + 20);
    const anchor = lx < CX - 6 ? 'end' : lx > CX + 6 ? 'start' : 'middle';
    const low = lowIdx.includes(i);
    text +=
      `<text x="${lx}" y="${ly}" text-anchor="${anchor}" font-size="12" font-weight="700" fill="${low ? RED : SUB}" font-family="'Noto Sans KR',sans-serif">${esc(labels[i])}</text>` +
      `<text x="${lx}" y="${ly + 14}" text-anchor="${anchor}" font-size="11" font-weight="800" fill="${low ? RED : INK}" font-family="'Montserrat',sans-serif">${Math.round(values[i] || 0)}점</text>`;
  }
  return (
    `<svg width="260" height="270" viewBox="0 0 260 276" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="오각형 진단 차트">` +
    grid + axes + area + dots + text +
    `</svg>`
  );
}

function scoresOf(d: Part5Data): Record<Part5AxisKey, number> {
  const out = {} as Record<Part5AxisKey, number>;
  for (const k of PART5_AXIS_LABELS) out[k] = Number(d.pentagon?.[k]?.score) || 0;
  return out;
}

export function buildPart5Email(data: Part5Data, fb: Part5Feedback): { subject: string; html: string } {
  const name = data.artist?.name?.trim() || '아티스트';
  const sc = scoresOf(data);
  const total = PART5_AXIS_LABELS.reduce((s, k) => s + sc[k], 0);
  const grade = gradeForTotal(total);
  const lowKeys = lowestTwoAxisKeys(sc);
  const lowIdx = lowKeys.map((k) => PART5_AXIS_LABELS.indexOf(k));
  const values = PART5_AXIS_LABELS.map((k) => sc[k]);
  const labels = PART5_AXIS_LABELS.map((k) => PART5_AXES.find((x) => x.key === k)!.label);
  const n = computePart5Numbers(data.simulation || { designerCount: null, currentRevenue: null, alignedRevenue: null });

  const subject = `${name} 진단 리포트가 도착했어요 — 오각형 ${total}점`;
  const R: string[] = [];

  R.push(headerRow('오토사장반 · PART 5', `${name} 시그니처 진단`));

  // 1. 지금 상태 — 총점 + 등급 + 오각형 SVG + 요약
  R.push(h('지금 상태', `오각형 ${total} / 25점`));
  R.push(
    `<tr><td align="center" style="padding:6px 0 2px">` +
      `<div style="display:inline-block;padding:6px 16px;border-radius:20px;background:${MINT_BG};color:${MINT};font-size:14px;font-weight:800">${esc(grade)}</div>` +
      `</td></tr>`,
  );
  R.push(`<tr><td align="center" style="padding:8px 0 4px">${pentagonSvg(values, labels, lowIdx)}</td></tr>`);
  // 막대 폴백 — 일부 메일 클라이언트(Gmail 등)가 인라인 SVG를 제거하므로 5축 점수를 표로도 보여준다
  R.push(
    barChartRow(
      labels.map((lb, i) => barRow(lb, values[i], 5, lowIdx.indexOf(i) < 0, `${values[i]}/5`)).join(''),
    ),
  );
  R.push(
    `<tr><td style="padding-bottom:2px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
      `<td width="50%" style="vertical-align:top;padding-right:6px">${scoreBox('가장 낮은 항목', lowKeys.map((k) => `${PART5_AXES.find((x) => x.key === k)!.label} ${sc[k]}점`), RED, '#FDECEE')}</td>` +
      `<td width="50%" style="vertical-align:top;padding-left:6px">${scoreBox('훈련장', [`7문항 중 ${data.training?.correct ?? 0}개 맞혔어요`], MINT, MINT_BG)}</td>` +
      `</tr></table></td></tr>`,
  );
  if (fb.summary?.trim()) R.push(noteRow(fb.summary));

  // 2. 다섯 가지를 하나씩 보면 — 항목별 진단
  R.push(h('다섯 가지를 하나씩 보면', '항목별'));
  for (const ax of PART5_AXES) {
    const v = data.pentagon?.[ax.key];
    const cf = fb.per_axis?.find((x) => (x.axis || '').trim() === ax.label);
    const low = lowKeys.includes(ax.key);
    const items: string[] = [];
    if (v?.text?.trim()) items.push(`입력: ${v.text.trim()}`);
    if (cf?.comment?.trim()) items.push(cf.comment.trim());
    if (!items.length) items.push('—');
    R.push(bulletBox(`${ax.label} · ${v?.score ?? '-'}점`, items, low ? AMBER : MINT, low ? AMBER_BG : MINT_BG));
  }

  // 3. 어긋난 지점
  R.push(h('어긋난 지점', '미스매치'));
  if (fb.misaligned?.trim()) R.push(noteRow(fb.misaligned));

  // 4. 이번에 손볼 두 가지 — 리뉴얼 처방 (낮은 2개만)
  R.push(h('이번에 손볼 두 가지', '처방'));
  (fb.renewal_plan || []).slice(0, 2).forEach((p) => {
    if (p?.title?.trim() || p?.body?.trim()) R.push(bulletBox(p.title || '처방', [p.body || ''], MINT, MINT_BG));
  });

  // 5. 이 얘기를 어떻게 꺼낼까요 — 면담 스크립트
  R.push(h('이 얘기를 어떻게 꺼낼까요', '면담 스크립트'));
  if (fb.interview_script?.trim()) R.push(noteRow(fb.interview_script));

  // 6. 숫자로 보면 — 수익 해석 (시뮬 입력 시)
  if (n.hasInput) {
    R.push(h('숫자로 보면', '수익'));
    R.push(
      `<tr><td>` +
        infoTable([
          ['늘어나는 돈', `월 ${won(n.deltaMonth)}원 · 연 ${won(n.deltaYear)}원`],
          ['순이익(월)', `${won(n.profitMonth)}원 (정렬후 × 15%)`],
          ['2호점', n.canSecondStore ? '순이익 2,000만 구간에 들어와요' : `2,000만까지 ${won(n.shortfall)}원 남았어요`],
        ]) +
        `</td></tr>`,
    );
    if (fb.revenue_note?.trim()) R.push(noteRow(fb.revenue_note));
  }

  // 7. 이번 주에 할 세 가지
  R.push(h('이번 주에 할 세 가지', '이번 주'));
  const weekly = (fb.weekly3 || []).slice(0, 3).map((w, i) => `${i + 1}. ${w}`);
  R.push(bulletBox('바로 시작해요', weekly.length ? weekly : ['—'], MINT, MINT_BG));

  R.push(
    closingRow(
      '한 달 뒤에 다시 진단해보시면 점수가 움직였는지 보여요.',
      'PART 6 — 다음 단원',
      `이 리포트는 ${name} 진단 답변으로 만든 맞춤 첨삭이에요 · 오토사장반`,
    ),
  );

  return { subject, html: page(`${name} 시그니처 진단 리포트`, R) };
}
