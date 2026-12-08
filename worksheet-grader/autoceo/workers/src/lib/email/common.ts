// 오토사장반 이메일 공용 디자인 부품. 모든 파트 렌더러가 재사용(톤 일관성).
// 인라인 스타일 + 테이블 기반(이메일 클라이언트 호환), 줄글 최소화.

export const MINT = '#00C4AA';
export const MINT_BG = '#EAFBF7';
export const AMBER = '#E08A2B';
export const AMBER_BG = '#FBF3E7';
export const INK = '#1a1a1a';
export const SUB = '#6b6b6b';
export const LINE = '#E6EAE8';
export const MONO = "font-family:'Montserrat','Noto Sans KR',sans-serif";
const FONT = "font-family:'Noto Sans KR','Apple SD Gothic Neo',-apple-system,sans-serif";

// 모델이 case_01 대신 case_1 / CASE_01 / 01 처럼 써서 `===` 매칭이 실패하면,
// 예전에는 카드가 빈 칸이나 캔드 문구로 조용히 나갔다. 스키마 enum으로 1차 방어하고
// 여기서 2차로 느슨하게 맞춰 본다. 그래도 못 찾으면 경고를 남긴다(조용히 넘어가지 않는다).
function loose(s: unknown): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]/g, '');
}

export function findById<T>(
  list: T[] | undefined,
  idOf: (item: T) => unknown,
  wanted: string,
  where: string,
): T | undefined {
  if (!list?.length) return undefined;
  const exact = list.find((x) => idOf(x) === wanted);
  if (exact) return exact;

  const target = loose(wanted);
  const hit =
    list.find((x) => loose(idOf(x)) === target) ??
    list.find((x) => loose(idOf(x)).replace(/0+(\d)/g, '$1') === target.replace(/0+(\d)/g, '$1'));

  if (hit) {
    console.warn('카드 ID 느슨한 매칭', { where, wanted, matched: String(idOf(hit)) });
    return hit;
  }
  console.warn('카드 ID 매칭 실패 — 해당 칸이 비어서 나갑니다', {
    where,
    wanted,
    got: list.map((x) => String(idOf(x))),
  });
  return undefined;
}

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
export function nl(s: string): string {
  return esc(s).replace(/\n/g, '<br>');
}
// 만원 단위 정수 → "1억 8,000만" 형태 (단위 '원'은 호출부에서 붙임)
export function won(manwon: number): string {
  if (!isFinite(manwon)) return '-';
  const eok = Math.floor(manwon / 10000);
  const man = manwon % 10000;
  if (eok > 0) return man > 0 ? `${eok}억 ${man.toLocaleString()}만` : `${eok}억`;
  return `${manwon.toLocaleString()}만`;
}

// 섹션 헤더 (tr)
export function h(title: string, kicker?: string): string {
  return (
    `<tr><td style="padding:30px 0 12px">` +
    (kicker ? `<div style="font-size:12px;font-weight:700;color:${MINT};letter-spacing:1px">${esc(kicker)}</div>` : '') +
    `<div style="font-size:19px;font-weight:800;color:${INK}">${esc(title)}</div></td></tr>`
  );
}

// 헤더 블록 (tr) — 파트 kicker + 큰 제목
export function headerRow(kicker: string, title: string): string {
  return (
    `<tr><td style="padding:4px 0 2px"><div style="font-size:12px;font-weight:700;color:${MINT};letter-spacing:1px">${esc(kicker)}</div>` +
    `<div style="font-size:24px;font-weight:900;color:${INK};margin-top:4px">${esc(title)}</div></td></tr>`
  );
}

// 라벨-값 정보 표
export function infoTable(rows: [string, string][]): string {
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

// 막대그래프 한 줄
export function barRow(label: string, value: number, max: number, hi: boolean, valueText?: string): string {
  const pct = Math.max(6, Math.round((value / Math.max(max, 1)) * 100));
  return (
    `<tr><td style="padding:11px 14px 4px">` +
    `<div style="font-size:12px;font-weight:700;color:${hi ? MINT : SUB}">${esc(label)}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:5px"><tr>` +
    `<td style="padding:0"><div style="background:#EEF2F1;border-radius:8px;height:22px">` +
    `<div style="width:${pct}%;background:${hi ? MINT : '#9AD8CC'};height:22px;border-radius:8px"></div></div></td>` +
    `<td width="110" style="padding-left:10px;text-align:right;white-space:nowrap;${MONO};font-weight:${hi ? 800 : 700};font-size:${hi ? 16 : 14}px;color:${hi ? MINT : INK}">${esc(valueText ?? won(value))}</td>` +
    `</tr></table></td></tr>`
  );
}

// 막대들을 테두리 카드로 감싸기 (tr). footer는 옵션.
export function barChartRow(bars: string, footer?: string): string {
  return (
    `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:14px">` +
    bars +
    (footer ? `<tr><td style="padding:10px 14px;border-top:1px solid ${LINE};font-size:12px;color:${SUB}">${footer}</td></tr>` : '') +
    `</table></td></tr>`
  );
}

// 민트 인용 노트 (tr)
export function noteRow(text: string): string {
  return `<tr><td style="padding-top:8px"><div style="border-left:3px solid ${MINT};background:${MINT_BG};border-radius:0 10px 10px 0;padding:12px 14px;font-size:14px;line-height:1.75;color:${INK}">${nl(text)}</div></td></tr>`;
}

// 배지 (인라인)
export function badge(text: string, tone: 'mint' | 'amber' = 'mint'): string {
  const c = tone === 'mint' ? MINT : AMBER;
  const bg = tone === 'mint' ? MINT_BG : AMBER_BG;
  return `<span style="display:inline-block;padding:3px 9px;border-radius:20px;background:${bg};color:${c};font-size:12px;font-weight:700">${esc(text)}</span>`;
}

// 잘한것/개선점 2박스 (tr)
export function wellImproveRow(well: string[], improve: string[]): string {
  return (
    `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
    `<td width="50%" style="vertical-align:top;padding-right:6px">${scoreBox('✅ 잘 잡은 것', well, MINT, MINT_BG)}</td>` +
    `<td width="50%" style="vertical-align:top;padding-left:6px">${scoreBox('🔍 한 번 더 볼 것', improve, AMBER, AMBER_BG)}</td>` +
    `</tr></table></td></tr>`
  );
}
export function scoreBox(title: string, items: string[], color: string, bg: string): string {
  return (
    `<div style="background:${bg};border-radius:14px;padding:15px 14px;min-height:96px">` +
    `<div style="font-size:13px;font-weight:800;color:${color};margin-bottom:8px">${esc(title)}</div>` +
    (items.length
      ? items.map((it) => `<div style="font-size:13px;line-height:1.65;color:${INK};margin-bottom:7px">${nl(it)}</div>`).join('')
      : `<div style="font-size:13px;color:${SUB}">—</div>`) +
    `</div>`
  );
}
export function bulletBox(title: string, items: string[], color: string = MINT, bg: string = MINT_BG): string {
  return (
    `<tr><td style="padding-top:10px"><div style="background:${bg};border-radius:12px;padding:13px 15px">` +
    `<div style="font-size:12px;font-weight:700;color:${color};margin-bottom:6px">${esc(title)}</div>` +
    items.map((it) => `<div style="font-size:13px;line-height:1.7;color:${INK}">· ${nl(it)}</div>`).join('') +
    `</div></td></tr>`
  );
}

// 비포애프터 결재/판단 카드 (situation + 핵심 한 줄 + 내판단→기대판단 2열 + 해설)
export function beforeAfterCard(opts: {
  tag: string; // "카드 01 · 상황요약"
  keyLine?: string;
  before: { label: string; value: string };
  after: { label: string; value: string };
  same: boolean; // after 강조색 결정
  commentary?: string;
}): string {
  const { tag, keyLine, before, after, same, commentary } = opts;
  return (
    `<tr><td style="padding-top:16px"><div style="border:1px solid ${LINE};border-radius:14px;overflow:hidden">` +
    `<div style="padding:13px 15px;background:#FAFBFB">` +
    `<div style="font-size:12px;font-weight:700;color:${SUB}">${esc(tag)}</div>` +
    (keyLine?.trim() ? `<div style="margin-top:6px;font-size:15px;font-weight:800;color:${INK}">${esc(keyLine)}</div>` : '') +
    `</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
    `<td width="50%" style="padding:12px 15px;border-top:1px solid ${LINE};vertical-align:top">` +
    `<div style="font-size:11px;font-weight:700;color:${SUB}">${esc(before.label)}</div>` +
    `<div style="margin-top:3px;font-size:14px;font-weight:700;color:${INK}">${esc(before.value)}</div></td>` +
    `<td width="50%" style="padding:12px 15px;border-top:1px solid ${LINE};border-left:1px solid ${LINE};vertical-align:top;background:${same ? MINT_BG : AMBER_BG}">` +
    `<div style="font-size:11px;font-weight:700;color:${same ? MINT : AMBER}">${esc(after.label)}</div>` +
    `<div style="margin-top:3px;font-size:14px;font-weight:700;color:${INK}">${esc(after.value)}</div></td>` +
    `</tr></table>` +
    (commentary?.trim() ? `<div style="padding:13px 15px;border-top:1px solid ${LINE};font-size:14px;line-height:1.75;color:#3a3f3d">${nl(commentary)}</div>` : '') +
    `</div></td></tr>`
  );
}

// 다크 강조 카드 (선언문 등) (tr)
export function statementCard(html: string): string {
  return `<tr><td><div style="background:${INK};border-radius:16px;padding:22px;text-align:center">${html}</div></td></tr>`;
}

// 마무리 + 다음 단원 (tr)
export function closingRow(closingText: string, nextLabel: string, footNote: string): string {
  return (
    `<tr><td style="padding-top:26px"><div style="border-top:1px solid ${LINE};padding-top:18px">` +
    (closingText?.trim() ? `<div style="font-size:14px;line-height:1.8;color:${INK}">${nl(closingText)}</div>` : '') +
    `<div style="margin-top:14px;padding:14px 16px;background:${MINT_BG};border-radius:12px">` +
    `<span style="font-size:12px;font-weight:700;color:${MINT}">다음 단원</span><br>` +
    `<span style="font-size:15px;font-weight:800;color:${INK}">${esc(nextLabel)}</span></div>` +
    `<div style="margin-top:16px;font-size:12px;color:${SUB}">${esc(footNote)}</div>` +
    `</div></td></tr>`
  );
}

// 전체 페이지 래핑
export function page(title: string, rows: string[]): string {
  return (
    `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">` +
    `<title>${esc(title)}</title></head>` +
    `<body style="margin:0;padding:0;background:#EEF2F1;${FONT}">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F1"><tr><td align="center" style="padding:24px 12px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:18px;padding:26px 22px 34px">` +
    rows.join('\n') +
    `</table></td></tr></table></body></html>`
  );
}
