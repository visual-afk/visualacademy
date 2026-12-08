// PART 8 — 2호점 사업계획서 검토 의견서 이메일. 공용 부품(email/common) 재사용.
// 참모 톤. 점수·등급·"부적격" 없음. 판단→기대 결재 병렬로 시각화. Canvas 서명 임베드.
import type { Part8Data, Part8Feedback } from '../parts/part8';
import { PART8_ANMUN, computePart8Numbers, computePart8Eligibility } from '../content/part8-cards';
import {
  page, headerRow, h, infoTable, noteRow, beforeAfterCard, bulletBox, closingRow, scoreBox,
  esc, won, MINT, MINT_BG, SUB, LINE, INK, findById,} from './email/common';

export function buildPart8Email(data: Part8Data, fb: Part8Feedback): { subject: string; html: string } {
  const name = data.respondent?.name?.trim() || '대표';
  const docNo = (fb.doc_no || data.docNo || 'AUTO-2026-0000').trim();
  const s1 = data.step1;
  const n = computePart8Numbers(s1);
  const subject = `[${docNo}] 2호점 사업계획서 검토 의견서`;
  const R: string[] = [];

  R.push(headerRow('오토사장반 · PART 8', `${name} 대표님의 2호점 사업계획서`));
  R.push(
    `<tr><td style="padding:2px 0 4px"><span style="display:inline-block;padding:5px 12px;border-radius:8px;background:#FAFBFB;border:1px solid ${LINE};font-size:12px;font-weight:700;color:${SUB};letter-spacing:.5px">문서번호 ${esc(docNo)}</span></td></tr>`,
  );

  // ■ 결재 여섯 건 검토 의견
  R.push(h('결재 여섯 건 검토 의견', 'STEP 2'));
  PART8_ANMUN.forEach((a) => {
    const sub = data.step2?.find((x) => x.caseId === a.id);
    const mine = sub?.decision || '(미결재)';
    const rv = findById(fb.approval_review, (x) => x.item_id, a.id, 'part8.approval_review');
    const same = mine === a.expected; // 같으면 민트, 다르면 앰버(재검토 뉘앙스)
    R.push(
      beforeAfterCard({
        tag: `${a.id} · ${a.situation}`,
        keyLine: rv?.key_line,
        before: { label: '대표님 결재', value: mine },
        // 참모 코멘트가 없으면 비워 둔다. 예전엔 여기에 캔드 문구가 들어가
        // 첨삭이 없는데도 진짜 검토 의견인 것처럼 보였다.
        after: { label: '참모 검토', value: rv?.key_line || '' },
        same,
        commentary: rv?.commentary,
      }),
    );
  });

  // ■ 권한 이양 계획 검토
  R.push(h('권한 이양 계획 검토', 'STEP 4'));
  const hl = data.step4?.hostLayers;
  if (hl) {
    R.push(
      `<tr><td>` +
        infoTable([
          ['Level 1 사장', hl.l1 || '—'],
          ['Level 2 원장', hl.l2 || '(공란)'],
          ['Level 3 중간관리자', hl.l3 || '(공란)'],
          ['Level 4 슈퍼바이저', hl.l4 || '해당 없음'],
        ]) +
        `</td></tr>`,
    );
  }
  if (fb.delegation_review?.trim()) R.push(noteRow(fb.delegation_review));

  // ■ 대표 적격 심사
  R.push(h('대표 적격 심사', 'STEP 3'));
  const aCount = (data.step3?.groupA ?? []).length;
  const bCount = (data.step3?.groupB ?? []).length;
  const elig = computePart8Eligibility(aCount, bCount);
  R.push(
    `<tr><td style="padding-bottom:6px">` +
      `<span style="display:inline-block;padding:6px 14px;border-radius:20px;background:${MINT_BG};color:${MINT};font-size:14px;font-weight:800">${esc(elig)}</span>` +
      `<span style="margin-left:10px;font-size:13px;color:${SUB}">A군 ${aCount}개 · B군 ${bCount}개</span>` +
      `</td></tr>`,
  );
  if (fb.eligibility_note?.trim()) R.push(noteRow(fb.eligibility_note));

  // ■ 5년 비전
  R.push(h('5년 비전', 'STEP 1'));
  R.push(
    `<tr><td>` +
      infoTable(
        [
          ['그룹 연매출', n.groupAnnual > 0 ? `${won(n.groupAnnual)}원` : '—'],
          ['매출 의존도', n.dependency != null ? `${n.dependency}%` : '—'],
          ['메인 시술', s1?.mainService || '—'],
          ['18년 후 예상가', n.projected.y18 > 0 ? `${n.projected.y18.toLocaleString()}원 (현재가 ${n.multiple18 ?? '-'}배)` : '—'],
        ].filter((r) => r[1] && r[1] !== '—') as [string, string][],
      ) +
      `</td></tr>`,
  );
  if (fb.vision_note?.trim()) R.push(noteRow(fb.vision_note));

  // ■ 먼저 할 세 가지
  R.push(h('먼저 할 세 가지', '실행 우선순위'));
  R.push(
    `<tr><td>${scoreBox('기한과 함께 실행해요', (fb.first_three || []).slice(0, 3), MINT, MINT_BG)}</td></tr>`,
  );

  // 취임 선언 + 서명
  R.push(h('취임 선언', 'STEP 5'));
  const s5 = data.step5;
  R.push(
    bulletBox('대표님이 남긴 선언', [
      `가장 먼저 놓을 일 — ${s5?.firstToRelease?.trim() || '(미입력)'}`,
      `가장 먼저 넘겨줄 사람 — ${s5?.firstSuccessor?.trim() || '(미입력)'}`,
    ]),
  );
  const sig = s5?.signature;
  if (typeof sig === 'string' && sig.startsWith('data:image/')) {
    R.push(
      `<tr><td style="padding-top:12px"><div style="border:1px solid ${LINE};border-radius:12px;padding:14px;text-align:center">` +
        `<div style="font-size:12px;font-weight:700;color:${SUB};margin-bottom:8px">대표이사 ${esc(name)} 서명</div>` +
        `<img src="${sig}" alt="서명" style="max-width:240px;max-height:100px;display:inline-block" />` +
        `</div></td></tr>`,
    );
  } else if (sig && typeof sig === 'string') {
    // 타이핑 대체 서명
    R.push(
      `<tr><td style="padding-top:12px"><div style="border:1px solid ${LINE};border-radius:12px;padding:16px 14px;text-align:center">` +
        `<div style="font-size:12px;font-weight:700;color:${SUB};margin-bottom:6px">대표이사 서명</div>` +
        `<div style="font-size:22px;font-weight:900;color:${INK}">${esc(sig)}</div>` +
        `</div></td></tr>`,
    );
  }

  if (fb.closing?.trim()) R.push(noteRow(fb.closing));

  R.push(
    closingRow(
      '',
      'PART 9 — 오토사장 100일 실행 로드맵',
      `이 의견서는 ${name} 대표님의 계획서(${docNo})로 만든 맞춤 검토예요 · 오토사장반`,
    ),
  );

  return { subject, html: page(`${name} 대표님의 2호점 사업계획서`, R) };
}
