// PART 6 — 아티스트 데뷔 기획서 첨삭 이메일. 공용 부품(email/common) 재사용.
// 점수·등급명 노출 없음(첨삭기준서 §1.2·§6.2). 낙서가 완성된 프로필 카드로 돌아오는 게 핵심 보상(PRD §2.3).
import type { Part6Data, Part6Feedback } from '../parts/part6';
import { PART6_CARDS, computePart6Numbers } from '../content/part6-cards';
import {
  page, headerRow, h, infoTable, noteRow, beforeAfterCard, closingRow, bulletBox,
  esc, won, MINT, INK, MONO, findById,} from './email/common';

// 원 단위 큰 금액 → "1억 8,000만원" (만원 미만은 절사, 표시는 근사)
function money(w: number): string {
  if (!isFinite(w) || w <= 0) return '0원';
  return `${won(Math.round(w / 10000))}원`;
}

// 다크 ARTIST PROFILE 카드 (tr) — profile_card 렌더
function profileCardRow(headline: string, lines: string[], ceoName: string, dateStr: string): string {
  const rows = lines
    .map((ln) => {
      const i = ln.indexOf('|');
      return i >= 0 ? ([ln.slice(0, i).trim(), ln.slice(i + 1).trim()] as [string, string]) : (['', ln.trim()] as [string, string]);
    })
    .filter((r) => r[1]);
  const body = rows
    .map(
      (r, i) =>
        `<tr>` +
        (r[0]
          ? `<td width="96" style="padding:9px 12px;${i ? `border-top:1px solid rgba(255,255,255,.10);` : ''}font-size:12px;font-weight:700;color:${MINT};letter-spacing:.5px;vertical-align:top">${esc(r[0])}</td>`
          : '') +
        `<td ${r[0] ? '' : 'colspan="2"'} style="padding:9px 12px;${i ? `border-top:1px solid rgba(255,255,255,.10);` : ''}font-size:14px;font-weight:600;color:#fff;line-height:1.6">${esc(r[1])}</td></tr>`,
    )
    .join('');
  return (
    `<tr><td><div style="background:${INK};border-radius:16px;padding:22px 20px">` +
    `<div style="${MONO};font-size:13px;font-weight:800;letter-spacing:3px;color:${MINT}">ARTIST PROFILE</div>` +
    `<div style="font-size:12px;color:rgba(255,255,255,.6);margin-top:2px">비주얼살롱 소속</div>` +
    (headline?.trim() ? `<div style="font-size:22px;font-weight:900;color:#fff;margin:14px 0 4px">${esc(headline)}</div>` : '') +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;border:1px solid rgba(255,255,255,.12);border-radius:12px">${body}</table>` +
    `<div style="margin-top:16px;display:flex;justify-content:space-between">` +
    `<span style="font-size:12px;color:rgba(255,255,255,.6)">데뷔 승인 <b style="color:#fff">${esc(ceoName)} 대표</b></span>` +
    `<span style="font-size:12px;color:rgba(255,255,255,.6);float:right">승인일 ${esc(dateStr)}</span></div>` +
    `</div></td></tr>`
  );
}

export function buildPart6Email(data: Part6Data, fb: Part6Feedback): { subject: string; html: string } {
  const s1 = data.step1;
  const s3 = data.step3;
  const s4 = data.step4;
  const designer = s1?.designerName?.trim() || '아티스트';
  const ceo = s1?.ceoName?.trim() || '대표';
  const n = computePart6Numbers(s4);
  const dateStr = (data.updatedAt || new Date().toISOString()).slice(0, 10);
  const subject = `[비주얼살롱] ${designer} 아티스트 데뷔 기획서가 도착했어요`;
  const R: string[] = [];

  // 헤더 + 첫 문단 (등급명·점수 없음)
  R.push(headerRow('오토사장반 · PART 6', `${designer} 아티스트 데뷔 기획서`));
  if (fb.opening_note?.trim()) R.push(noteRow(fb.opening_note));

  // 블록 A — 아티스트 프로필 카드
  R.push(h('아티스트 프로필 카드', '블록 A'));
  R.push(profileCardRow(fb.profile_card?.headline || (s3?.reverse?.alias?.after || designer), fb.profile_card?.lines || [], ceo, dateStr));

  // 블록 B — 진단 카드 4 피드백 (정답/오답 아님 → 민트 톤 통일)
  R.push(h('매칭 진단 카드 피드백', '블록 B'));
  PART6_CARDS.forEach((card, i) => {
    const ans = data.step2?.cases?.find((x) => x.id === card.id);
    const mine = card.options.length ? ans?.choice || '(미선택)' : '방향성 서술';
    const cf = findById(fb.case_feedback, (x) => x.case_id, card.id, 'part6.case_feedback');
    R.push(
      beforeAfterCard({
        tag: `${String(i + 1).padStart(2, '0')} · ${card.situation}`,
        keyLine: cf?.key_line,
        before: { label: '내 판단', value: mine },
        after: { label: '강의는 이렇게 봐요', value: cf?.key_line || '' },
        same: true,
        commentary: cf?.commentary,
      }),
    );
  });

  // 블록 D — 데뷔 수익 시뮬 (본인 숫자, 크게)
  if (n.nowMonthly > 0 || n.matchedMonthly > 0) {
    R.push(h('데뷔 수익 시뮬', '내 숫자로'));
    R.push(
      `<tr><td>` +
        infoTable(
          [
            ['지금 월매출', money(n.nowMonthly)],
            ['매칭 후', money(n.matchedMonthly)],
            ['월 차이', money(n.monthlyDiff)],
            ['1년 차이', money(n.yearlyDiff)],
            ['전체 적용', money(n.allApplied)],
          ].filter((r) => r[1] && r[1] !== '0원') as [string, string][],
        ) +
        `</td></tr>`,
    );
    if (n.targetAdjusted)
      R.push(noteRow(`목표 재방률이 현재보다 낮게 적혀 있어서, 현재+25%p인 ${n.usedTargetRevisit}%로 잡고 계산했어요. 다시 확인해보면 좋아요.`));
    if (s4?.visionText?.trim())
      R.push(noteRow(`이 돈이면 하고 싶은 것 — "${s4.visionText.trim()}". 이건 ${designer} 아티스트 한 명 바꿔서 나온 숫자예요.`));
  }

  // 블록 C/E — 데뷔 실행 체크리스트
  if (fb.checklist?.length) {
    R.push(h('데뷔 실행 체크리스트', '블록 C'));
    R.push(bulletBox('이번 주에 딱 하나만', fb.checklist.map((c) => `□ ${c}`)));
  }

  // 맺음말 → PART 7
  R.push(
    closingRow(
      fb.closing || '이 기획서는 문서로 끝나면 아무것도 안 바뀌어요. 체크리스트 중에 딱 하나만 이번 주에 해보세요. 활동명 바꾸는 거면 5분이면 돼요.',
      'PART 7 — 아티스트 역량 차트 (사장 육각형)',
      `이 결과지는 ${ceo} 대표님이 지명한 ${designer} 아티스트 기획서로 만든 맞춤 첨삭이에요 · 비주얼살롱 오토사장반`,
    ),
  );

  return { subject, html: page(`${designer} 아티스트 데뷔 기획서`, R) };
}
