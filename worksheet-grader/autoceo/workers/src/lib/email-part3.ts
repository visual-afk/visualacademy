// PART 3 — 아티스트 CS 등급 심사 첨삭 이메일. 공용 부품(email/common) 재사용.
// 채점·점수·개수 없음(첨삭기준서 §2-3). PDF 없음. 등급은 도달 층 언어로 함께 제시.
import type { Part3Data, Part3Feedback } from '../parts/part3';
import { PART3_CARDS, computePart3Numbers, type Part3ArtistInput } from '../content/part3-cards';
import {
  page, headerRow, h, infoTable, noteRow, bulletBox, wellImproveRow, beforeAfterCard, closingRow,
  won, MINT, MINT_BG,
} from './email/common';

const GRADE_TONE: Record<string, string> = { S: '3층까지', A: '2층까지', B: '1층까지', C: '1층이 흔들려요' };

function toArtistInputs(d: Part3Data): Part3ArtistInput[] {
  return (d.artists ?? []).map((a) => ({
    name: a.name,
    currentRevenue: a.currentRevenue || 0,
    floor1: a.floor1 || 0,
    floor2: a.floor2 || 0,
    floor3: a.floor3 || 0,
    targetGrade: a.targetGrade,
  }));
}

export function buildPart3Email(data: Part3Data, fb: Part3Feedback): { subject: string; html: string } {
  const name = data.respondent?.name?.trim() || '대표';
  const num = computePart3Numbers(toArtistInputs(data), data.simulation?.avgTicket || 12, data.simulation?.targetPeriod || '6개월');
  const subject = `[오토사장반] ${name} 대표님, 아티스트 등급표와 교육 지시서를 보내드려요 — PART 3`;
  const R: string[] = [];

  R.push(headerRow('오토사장반 · PART 3', `${name} 대표님의 아티스트 CS 등급표`));

  // ① 아티스트 등급표 (숫자 점수 비노출, 등급 + 도달 층)
  R.push(h('아티스트 등급표', '한눈에'));
  R.push(
    `<tr><td>` +
      infoTable(
        num.artists.map((a) => [
          a.name,
          `${a.grade}등급 · ${GRADE_TONE[a.grade] || a.gradeLabel}`,
        ]) as [string, string][],
      ) +
      `</td></tr>`,
  );
  if (fb.diagnosis?.trim()) R.push(noteRow(fb.diagnosis));

  // ② 3층까지 올리면 (시뮬레이션)
  R.push(h('3층까지 올리면 얼마가 될까요', '시뮬레이션'));
  R.push(
    `<tr><td>` +
      infoTable([
        ['현재 매장 월매출', `${won(num.currentTotal)}원`],
        [`목표(${num.targetPeriod})`, `${won(num.projectedTotal)}원`],
        ['늘어나는 매출', `+${won(num.revenueDelta)}원`],
        ['목표 월순익', `${won(num.projectedProfit)}원`],
      ]) +
      `</td></tr>`,
  );
  const uplifts = num.artists.filter((a) => a.uplift > 0).map((a) => `${a.name} 하나만 올려도 매달 +${won(a.uplift)}원`);
  if (uplifts.length) R.push(bulletBox('한 명씩 올렸을 때', uplifts, MINT, MINT_BG));
  if (num.exceeds2000)
    R.push(
      noteRow(
        '순익이 2천을 넘어요. 여기서부터는 세금으로 절반 내는 것보다 2호점을 내는 게 쌉니다. CS 교육이 2호점으로 가는 길이에요.',
      ),
    );

  // ③ 클레임 분류 카드 (PDF 대신 본문 요약)
  R.push(h('클레임 분류 카드', 'A · B · C'));
  R.push(
    `<tr><td>` +
      infoTable([
        ['A유형 · 디자인 불만', '원한 결과와 다름 → 기술 교육 / 상담 시 결과 시각화'],
        ['B유형 · 시술 손상', '원리·상담카드·실수 확인 → 시술 전 모발진단 의무화'],
        ['C유형 · 무반응', '불만 없이 안 옴 → 재방율 데이터로 감지, CS·세일즈'],
      ]) +
      `</td></tr>`,
  );

  // ④ 결재 8건 해설 (내 선택 vs 정답)
  R.push(h('결재 8건 해설', '대표님의 판단'));
  PART3_CARDS.forEach((card) => {
    const dec = data.decisions?.find((x) => x.cardId === card.id);
    const mine = dec?.choice || '(미선택)';
    const correct = mine === card.answer;
    const cf = fb.decision_feedback?.find((x) => x.card_id === card.id);
    R.push(
      beforeAfterCard({
        tag: `카드 ${String(card.id).padStart(2, '0')} · ${card.situation}`,
        keyLine: cf?.key_line,
        before: { label: '대표님 선택', value: mine },
        after: { label: correct ? '이렇게 보셨어요' : '강의는 이렇게 봐요', value: card.answer },
        same: correct, // 일치 → 민트, 다름 → 앰버
        commentary: cf?.commentary,
      }),
    );
  });

  // ⑤ 우선순위 코칭
  if (fb.priority_coaching?.length) {
    R.push(h('우선순위 코칭', '먼저 잡을 것'));
    R.push(bulletBox('이 사람부터예요', fb.priority_coaching, MINT, MINT_BG));
  }

  // ⑥ CS 교육 지시서
  const dir = data.directive;
  R.push(h('CS 교육 지시서', '실장 전달용'));
  R.push(
    `<tr><td>` +
      infoTable(
        (
          [
            ['교육 상태', dir?.educationStatus || '-'],
            ['이번 달에 만들 것', dir?.monthlyDeliverable || '-'],
            ['만들 사람', dir?.deliverableOwner || '-'],
            ['마감', dir?.deadline || '-'],
            ['1순위', dir?.priorityArtist || '-'],
            ['클레임 노트', dir?.claimNoteOwner || '-'],
            ['주간 점검', dir?.checkDay || '-'],
            ['대표 서명', dir?.signature || name],
          ] as [string, string][]
        ).filter((r) => r[1] && r[1] !== '-'),
      ) +
      `</td></tr>`,
  );
  if (fb.directive_note?.trim()) R.push(noteRow(fb.directive_note));

  // ⑦ 잘 보신 것 / 한 번 더 볼 것
  R.push(h('심사 총평', '한눈에'));
  R.push(wellImproveRow(fb.well_done || [], fb.to_improve || []));

  R.push(
    closingRow(
      fb.closing || '',
      'PART 4 — 다음 단원',
      `이 결과지는 ${name} 대표님의 심사 답변으로 만든 맞춤 첨삭이에요 · 오토사장반`,
    ),
  );

  return { subject, html: page(`${name} 대표님의 아티스트 CS 등급표`, R) };
}
