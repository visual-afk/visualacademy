// PART 1 — 대표 취임 기획서 첨삭 이메일. 공용 부품(email/common) 재사용.
// 채점·등급 없음(첨삭기준서 제0장). "내 판단 → 강의 관점" 병렬로 시각화.
import type { Part1Data, Part1Feedback } from '../parts/part1';
import { PART1_CASES, computePart1Numbers } from '../content/part1-cards';
import {
  page, headerRow, h, infoTable, noteRow, beforeAfterCard, closingRow, scoreBox,
  esc, won, MINT, MINT_BG, SUB, findById,} from './email/common';

export function buildPart1Email(data: Part1Data, fb: Part1Feedback): { subject: string; html: string } {
  const name = data.respondent?.name?.trim() || '대표';
  const a1 = data.article1;
  const n = computePart1Numbers(a1);
  const subject = `[오토사장반] ${name} 대표님의 취임 기획서 — PART 1`;
  const R: string[] = [];

  R.push(headerRow('오토사장반 · PART 1', `${name} 대표님의 취임 기획서`));

  // 제1조 사업 규모
  R.push(h('사업 규모 산정', '제1조'));
  R.push(
    `<tr><td>` +
      infoTable([
        ['아티스트', `${a1.designerCount}명`],
        ['연 순이익', `${won(n.annualProfit)}원`],
        ['대표 시급 배수', n.multiplier != null ? `현재의 ${n.multiplier}배` : '—'],
      ]) +
      `</td></tr>`,
  );
  if (fb.article1_comment?.trim()) R.push(noteRow(fb.article1_comment));

  // 제2조 대표 판단 (5 케이스)
  R.push(h('대표 판단 능력 확인', '제2조'));
  PART1_CASES.forEach((card, i) => {
    const ans = data.article2?.cases?.find((x) => x.id === card.id);
    const mine = card.options.length ? ans?.choice || '(미선택)' : '서술형 답변';
    const cf = findById(fb.cases, (x) => x.case_id, card.id, 'part1.cases');
    R.push(
      beforeAfterCard({
        tag: `${String(i + 1).padStart(2, '0')} · ${card.situation}`,
        keyLine: cf?.key_line,
        before: { label: '내 판단', value: mine },
        after: { label: '강의는 이렇게 봐요', value: cf?.key_line || '' },
        same: true, // 정답/오답 아님 → 민트 톤 통일
        commentary: cf?.comment,
      }),
    );
  });

  // 제3조 1호 아티스트
  R.push(h('1호 아티스트 기획', '제3조'));
  const a3 = data.article3;
  R.push(
    `<tr><td>` +
      infoTable(
        [
          ['활동명', a3?.designerName || '-'],
          ['시그니처', a3?.signatureService || '-'],
          ['타겟', a3?.targetCustomer || '-'],
          ['한 줄 캐릭터', a3?.characterOneline || '-'],
          ['목표', `6개월 ${a3?.goal6m ?? '-'} · 12개월 ${a3?.goal12m ?? '-'}`],
        ].filter((r) => r[1] && r[1] !== '-') as [string, string][],
      ) +
      `</td></tr>`,
  );
  if (fb.article3_comment?.trim()) R.push(noteRow(fb.article3_comment));

  // 제4조 대표 업무 범위
  R.push(h('대표 업무 범위 확정', '제4조'));
  if (fb.article4_comment?.trim()) R.push(noteRow(fb.article4_comment));

  // 판단 성향 + 이미 선명한 것 / 다음에 채울 것
  R.push(h('대표님 판단 성향', '한눈에'));
  if (fb.judgment_type?.trim())
    R.push(
      `<tr><td style="padding-bottom:6px"><span style="display:inline-block;padding:6px 14px;border-radius:20px;background:${MINT_BG};color:${MINT};font-size:14px;font-weight:800">${esc(fb.judgment_type)}</span></td></tr>`,
    );
  R.push(
    `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
      `<td width="50%" style="vertical-align:top;padding-right:6px">${scoreBox('이미 선명한 것', fb.already_sharp || [], MINT, MINT_BG)}</td>` +
      `<td width="50%" style="vertical-align:top;padding-left:6px">${scoreBox('다음에 채울 것', fb.next_to_fill || [], SUB, '#F4F6F5')}</td>` +
      `</tr></table></td></tr>`,
  );
  if (fb.overall_comment?.trim()) R.push(noteRow(fb.overall_comment));

  R.push(
    closingRow(
      '',
      'PART 2 — 매장 운영 규정 제1호',
      `이 결과지는 ${name} 대표님의 답변으로 만든 맞춤 첨삭이에요 · 오토사장반`,
    ),
  );

  return { subject, html: page(`${name} 대표님의 취임 기획서`, R) };
}
