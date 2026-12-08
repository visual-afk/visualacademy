// PART 4 — 「재방 공식 상담 스크립트」 첨삭 이메일. 공용 부품(email/common) 재사용.
// 점수·등급(S/A/B/C/D) 표기 없음(기준서 §12·§13-2). 코칭 톤.
import type { Part4Data, Part4Feedback } from '../parts/part4';
import { PART4_CASES, computeABC } from '../content/part4-cards';
import {
  page, headerRow, h, infoTable, noteRow, wellImproveRow, bulletBox, beforeAfterCard, closingRow,
  AMBER, AMBER_BG, findById,} from './email/common';

export function buildPart4Email(data: Part4Data, fb: Part4Feedback): { subject: string; html: string } {
  const name = data.respondent?.name?.trim() || '대표';
  const subject = `[오토사장반] PART 4 워크시트 첨삭 — ${name}님`;
  const R: string[] = [];

  R.push(headerRow('오토사장반 · PART 4', `${name} 대표님의 재방 공식 상담 스크립트`));

  // 총평 (점수·등급 없음)
  if (fb.overall_note?.trim()) R.push(noteRow(fb.overall_note));

  // 상담 스크립트 핵심 스냅샷 — ABC 배수 (계산 검증 시각화)
  const p3 = data.phase3;
  const abc = computeABC(p3?.abc?.aPrice ?? null, p3?.abc?.bPrice ?? null, p3?.abc?.cPrice ?? null);
  if (abc.ab != null || abc.bc != null) {
    R.push(h('ABC 코스 앵커링', '계산 확인'));
    R.push(
      `<tr><td>` +
        infoTable(
          [
            ['A÷B 배수', abc.ab != null ? `${abc.ab}배 ${abc.abOk ? '(적정)' : '(조정 필요)'}` : '—'],
            ['B÷C 배수', abc.bc != null ? `${abc.bc}배 ${abc.bcOk ? '(적정)' : '(조정 필요)'}` : '—'],
          ].filter((r) => r[1] !== '—') as [string, string][],
        ) +
        `</td></tr>`,
    );
  }

  // 잘한 점 / 보완할 점
  R.push(h('짚어드릴게요', '첨삭'));
  R.push(wellImproveRow(fb.well_done || [], fb.to_improve || []));

  // 강제 지적 항목 (§12-3) — 해당 시만, 앰버 톤으로 강조
  if ((fb.forced_points || []).length) {
    R.push(bulletBox('꼭 짚고 넘어가고 싶은 것', fb.forced_points, AMBER, AMBER_BG));
  }

  // 케이스 카드 첨삭 (제출 시)
  if ((fb.case_feedback || []).length) {
    R.push(h('케이스 카드', '별지'));
    fb.case_feedback.forEach((cf) => {
      const card = findById(PART4_CASES, (x) => x.id, cf.case_id, 'part4.case_feedback');
      const mine = data.cases?.find((x) => x.id === cf.case_id)?.choice || '(미선택)';
      R.push(
        beforeAfterCard({
          tag: card?.title || cf.case_id,
          keyLine: cf.key_line,
          before: { label: '내 선택', value: mine },
          after: { label: '강의는 이렇게 봐요', value: cf.key_line || '' },
          same: true, // 정답/오답 표기 아님 → 민트 톤 통일
          commentary: cf.commentary,
        }),
      );
    });
  }

  // 다음 행동 1개 + 마무리
  const closeParts: string[] = [];
  if (fb.next_action?.trim()) closeParts.push(`이번 주에 하실 일은 하나예요.\n${fb.next_action.trim()}`);
  if (fb.closing?.trim()) closeParts.push(fb.closing.trim());
  R.push(
    closingRow(
      closeParts.join('\n\n'),
      'PART 5 — 다음 단원',
      `이 결과지는 ${name} 대표님의 답변으로 만든 맞춤 첨삭이에요 · 오토사장반`,
    ),
  );

  return { subject, html: page(`${name} 대표님의 재방 공식 상담 스크립트`, R) };
}
