// PART 7 — VS-100 「100일 챌린지 계약서」 본사 승인 통지 이메일. 공용 부품 재사용.
// 채점·등급·점수 없음(첨삭기준서 제0장). 본사 담당자가 가맹점 대표에게 보내는 톤.
import type { Part7Data, Part7Feedback } from '../parts/part7';
import { PART7_CASES, computePart7Numbers } from '../content/part7-cards';
import {
  page, headerRow, h, infoTable, noteRow, beforeAfterCard, bulletBox, closingRow,
  MINT, MINT_BG, SUB, findById,} from './email/common';

function digits(v: number | null | undefined): string {
  return v != null && isFinite(v) ? v.toLocaleString() : '-';
}

export function buildPart7Email(data: Part7Data, fb: Part7Feedback): { subject: string; html: string } {
  const s1 = data.step1;
  const ceo = s1?.ceoName?.trim() || '대표';
  const artist = s1?.artistName?.trim() || '아티스트';
  const code = (fb.project_code || data.project_code || 'VS-100-XXXX').trim();

  // 재작성 필요 여부 → 제목 분기 (기준서 §5-1)
  const c3 = data.step3?.cases?.find((x) => x.id === 'case_03');
  const c3NoDigit = !/[0-90-9]|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|분|시|회/.test((c3?.reason ?? ''));
  const a2Missing = (data.step4?.article2 ?? []).some(
    (x) => (x?.item ?? '').trim() && !/[0-90-9]/.test(x?.value ?? ''),
  );
  const needRewrite = Boolean((fb.next_action ?? '').includes('수정')) || c3NoDigit || a2Missing;
  const subject = needRewrite
    ? `[비주얼살롱 본사] ${ceo} 대표님, 계약서 두 곳만 수정해 주세요`
    : `[비주얼살롱 본사] ${ceo} 대표님, VS-100 프로젝트 검토 결과예요`;

  const n = computePart7Numbers({
    followers: s1?.followers ?? null,
    revenue: s1?.revenue ?? null,
    lineupCount: (data.step2?.lineup ?? []).filter(
      (x) => (x?.name ?? '').trim() && (x?.name ?? '').trim() !== '미정',
    ).length,
  });

  const R: string[] = [];

  // 1. 인사 + 프로젝트 코드
  R.push(headerRow(`비주얼살롱 본사 · VS-100 PROJECT · ${code}`, `${ceo} 대표님, 검토 결과예요`));
  if (fb.greeting?.trim()) R.push(noteRow(fb.greeting));

  // 2. 등록 정보 요약 (평가 없음)
  R.push(h('소속 아티스트 등록 정보', 'STEP 1'));
  const infoRows: [string, string][] = [
    ['소속사', s1?.agencyName || '-'],
    ['대표이사', s1?.ceoName || '-'],
    ['아티스트', `${s1?.artistName || '-'} (${s1?.rank || '-'})`],
  ];
  if (s1?.followers != null) infoRows.push(['현재 팔로워', `${digits(s1.followers)}명`]);
  if (s1?.revenue != null) infoRows.push(['현재 월매출', `${digits(s1.revenue)}만원`]);
  R.push(`<tr><td>${infoTable(infoRows)}</td></tr>`);
  if (fb.registration_summary?.trim()) R.push(noteRow(fb.registration_summary));

  // 100일 후 목표 수치 (성장 시뮬 요약)
  R.push(
    `<tr><td style="padding-top:8px">${infoTable(
      [
        ['100일 뒤', `팔로워 ${digits(n.projection.followers.d100)} · 월매출 ${digits(n.projection.revenue.d100)}만`],
        ['라인업', `${n.lineup.count}명 · 월매출 ${digits(n.lineup.monthlyRevenue)}만 · 월 순익 ${digits(n.lineup.monthlyProfit)}만`],
      ] as [string, string][],
    )}</td></tr>`,
  );

  // 3. 판단 카드 5장 피드백 (✅ 묶음은 위 문안에서 자연히, 여기선 카드별 비포애프터)
  R.push(h('판단 카드 검토', 'STEP 3'));
  PART7_CASES.forEach((card, i) => {
    const ans = data.step3?.cases?.find((x) => x.id === card.id);
    const cf = findById(fb.case_feedback, (x) => x.case_id, card.id, 'part7.case_feedback');
    let mine = card.options.length ? ans?.choice || '(미선택)' : '서술형 답변';
    if (card.id === 'case_04' && ans) mine = `해야 할 것 ${ans.doRatio ?? '-'}% · 하지 말 것 ${ans.avoidRatio ?? '-'}%`;
    R.push(
      beforeAfterCard({
        tag: `CASE ${String(i + 1).padStart(2, '0')} · ${card.situation}`,
        keyLine: cf?.key_line,
        before: { label: '내 판단', value: mine },
        after: { label: '본사 관점', value: cf?.key_line || '' },
        same: true, // 정답/오답 아님 → 민트 톤 통일
        commentary: cf?.commentary,
      }),
    );
  });

  // 4. 계약서 검토 (제1~4조)
  R.push(h('계약서 검토', 'STEP 4'));
  const s4 = data.step4;
  const a1 = (s4?.article1 ?? []).filter((x) => (x?.item ?? '').trim());
  if (a1.length)
    R.push(
      `<tr><td>${infoTable(
        a1.map((x) => [x.item, x.perWeek != null ? `주 ${x.perWeek}회` : '횟수 미입력'] as [string, string]),
      )}</td></tr>`,
    );
  if (fb.contract_review?.article1?.trim()) R.push(noteRow(fb.contract_review.article1));

  const a2 = (s4?.article2 ?? []).filter((x) => (x?.item ?? '').trim());
  if (a2.length)
    R.push(bulletBox('제2조 하지 말 것', a2.map((x) => `${x.item} — 기준 ${x.value || '수치 미입력'}`), SUB, '#F4F6F5'));
  if (fb.contract_review?.article2?.trim()) R.push(noteRow(fb.contract_review.article2));

  const a3 = s4?.article3;
  if (a3)
    R.push(
      `<tr><td style="padding-top:8px">${infoTable(
        [
          ['선입금', `${digits(a3.deposit)}원`],
          ['몰수 기준', `${digits(a3.forfeitCount)}회`],
          ['완주 상금', `${digits(a3.prize)}원`],
        ] as [string, string][],
      )}</td></tr>`,
    );
  if (fb.contract_review?.article3?.trim()) R.push(noteRow(fb.contract_review.article3));

  const a4 = s4?.article4;
  if (a4)
    R.push(
      `<tr><td style="padding-top:8px">${infoTable(
        [
          ['제4조 목표', `팔로워 ${digits(a4.targetFollowers)} · 월매출 ${digits(a4.targetRevenue)}만`],
          ['기간', `${a4.startDate || '-'} ~ ${a4.endDate || '-'}`],
        ] as [string, string][],
      )}</td></tr>`,
    );
  if (fb.contract_review?.article4?.trim()) R.push(noteRow(fb.contract_review.article4));

  // 5. 선입금 고지
  if (fb.deposit_note?.trim()) {
    R.push(h('선입금 안내', '필수 고지'));
    R.push(bulletBox('선입금 운영 안내', [fb.deposit_note], MINT, MINT_BG));
  }

  // 6. 다음 액션 + 7. 마무리
  if (fb.next_action?.trim()) {
    R.push(h('다음 액션', needRewrite ? '수정 요청' : '서명'));
    R.push(noteRow(fb.next_action));
  }
  R.push(
    closingRow(
      `100일 뒤에 ${artist}님이 어떻게 달라졌는지 궁금해요.`,
      'PART 8 — 리더십 & 오토사장 운영',
      `이 결과지는 ${ceo} 대표님의 제출로 만든 검토 결과예요 · 비주얼살롱 본사 · ${code}`,
    ),
  );

  return { subject, html: page(`${ceo} 대표님, VS-100 검토 결과`, R) };
}
