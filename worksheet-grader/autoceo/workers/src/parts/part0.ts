// PART 0 — 소속사 설립 신고서. PartModule 구현.
import type { PartModule, Part0Data, Part0Feedback } from '../lib/types';
import { PART0_RUBRIC_MD } from '../content/part0-rubric.generated';
import { PART0_CARDS } from '../content/part0-cards';
import { computePart0Numbers, artistsTargetSum } from '../lib/part0-calc';
import { buildPart0Email } from '../lib/email-part0';

const PART0_TOOL = {
  name: 'submit_feedback',
  description:
    'PART 0 제출물을 첨삭기준서에 따라 채점하되, 결과는 표·그래프·비포애프터로 보여줄 수 있게 "짧고 구조적으로" 쓴다. 한 항목은 1~3문장. 같은 표현 반복 금지, 이모지 금지, 군더더기 없이.',
  input_schema: {
    type: 'object',
    properties: {
      casting_feedback: {
        type: 'array',
        items: { type: 'string' },
        description: '캐스팅에서 짚을 점(첨삭기준서 §5). 해당하는 것만, 각 1문장. 없으면 빈 배열.',
      },
      growth_note: {
        type: 'string',
        description:
          '김칫국 숫자에 대한 코멘트(§4-1). 디자이너 수·1인 월매출·순이익률·회수기간 중 핵심만 1~2문장. 계산값을 인용.',
      },
      vision_feedback: {
        type: 'string',
        description: '5년 뒤 그림(§4-2 질문1)에 대한 1문장. 미입력/5자 미만이면 빈 문자열.',
      },
      decision_feedback: {
        type: 'array',
        description: '결재 카드 5장. 반드시 5개, card_id 1~5.',
        items: {
          type: 'object',
          properties: {
            card_id: { type: 'integer' },
            key_line: {
              type: 'string',
              description: '이 카드의 핵심을 22자 이내 한 줄로. 예: "꽉 찬 예약판은 가격을 올릴 신호"',
            },
            commentary: {
              type: 'string',
              description:
                '대표님의 판단 해설. 2~3문장으로 짧게. 대표님 사유를 짧게 인용하고, 다른 선택이면 왜 아닌지 한 문장. §6-2 톤.',
            },
          },
          required: ['card_id', 'key_line', 'commentary'],
        },
      },
      well_done: {
        type: 'array',
        items: { type: 'string' },
        description: '✅ 잘 잡은 것 2~3개. 각 1문장, 대표님 답변을 근거로 구체적으로. 근거 없는 칭찬 금지.',
      },
      to_improve: {
        type: 'array',
        items: { type: 'string' },
        description: '🔍 한 번 더 볼 것 1~3개. 각 1문장. "틀렸다"가 아니라 "이렇게 보면 더 좋아요" 톤. 없으면 빈 배열.',
      },
      statement_feedback: {
        type: 'string',
        description: '대표님의 한 마디(§7)에 대한 1~2문장. 미입력이면 빈 문자열.',
      },
      closing: {
        type: 'string',
        description: '마무리 1~2문장 + PART 1 연결. 점수·등급 언급 금지.',
      },
    },
    required: [
      'casting_feedback',
      'growth_note',
      'vision_feedback',
      'decision_feedback',
      'well_done',
      'to_improve',
      'statement_feedback',
      'closing',
    ],
  },
} as const;

function quote(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}

function userContent(raw: unknown): string {
  const data = raw as Part0Data;
  const L: string[] = [];
  const n = computePart0Numbers(data.step1);
  const s1 = data.step1;
  const s2 = data.step2;

  L.push('# 채점 대상 제출물');
  L.push('\n## STEP 1 — 김칫국 시뮬레이터 입력');
  L.push(`- 가용 자본금: ${s1.capital}만원`);
  L.push(`- 목표 디자이너 수: ${s1.designerCount}명`);
  L.push(`- 디자이너 1인 목표 월매출: ${s1.revenuePerDesigner}만원`);
  L.push(`- 목표 순이익률: ${s1.profitMargin}%`);
  L.push('\n### 자동 계산 결과 (이 숫자를 첨삭에 인용하세요)');
  L.push(`- 1호점 월매출 ${n.monthlyRevenue}만원 / 월 순이익 ${n.monthlyProfit}만원 / 연 순이익 ${n.yearlyProfit}만원`);
  L.push(`- 투자금 회수 ${n.paybackMonths ?? '계산불가'}개월`);
  L.push(`- 2년 뒤(2호점) 월 순이익 ${n.profit2y}만원 / 연 ${n.yearly2y}만원`);
  L.push(`- 5년 뒤(5호점) 월 순이익 ${n.profit5y}만원 / 연 ${n.yearly5y}만원`);
  L.push(`- 1인 하루 매출(월목표÷20) ${n.dailyRevenuePerDesigner}만원`);
  L.push(`\n- 서술형 "5년 뒤 나는 뭘 하고 있을까요?": ${quote(s1.vision5y)}`);
  L.push(`- 서술형 "그 돈으로 제일 먼저 하고 싶은 건?": ${quote(s1.firstWish)}`);

  L.push('\n## STEP 2 — 소속사 설립 신고서');
  L.push(`- 소속사명: ${quote(s2.agencyName)}`);
  L.push(`- 대표이사: ${quote(s2.ceoName)}`);
  L.push(`- 슬로건: ${quote(s2.slogan)}`);
  L.push(`- 아티스트 ${s2.artists?.length ?? 0}명:`);
  for (const a of s2.artists ?? [])
    L.push(`    · ${a.name || '(무명)'} / 컨셉 ${(a.concepts ?? []).join('·') || '-'} / 주력 ${a.service || '-'} / 목표매출 ${a.targetRevenue}만원`);
  L.push(`- 아티스트 목표매출 합계: ${artistsTargetSum(data)}만원 (STEP1 월매출 ${n.monthlyRevenue}만원과 비교)`);

  L.push('\n## STEP 3 — 결재 카드 (정답은 내부 판정용, 화면·이메일에 정답 언급 금지)');
  for (const card of PART0_CARDS) {
    const d = data.step3.decisions?.find((x) => x.cardId === card.id);
    L.push(`\n### 카드 ${String(card.id).padStart(2, '0')} — ${card.situation}`);
    L.push(`- 선택지: ${card.options.join(' / ')}`);
    L.push(`- (내부) 정답: ${card.answer}`);
    L.push(`- 대표님의 선택: ${d?.choice ?? '(미제출)'}`);
    L.push(`- 대표님의 사유: ${quote(d?.reason ?? '')}`);
  }

  L.push('\n## STEP 4 — 대표님의 한 마디');
  L.push(`- "나는 ${quote(data.step4.statement)}을(를) 하는 사람이다."`);
  L.push('\n위 제출물을 첨삭기준서대로 채점하고 submit_feedback로 제출하세요. decision_feedback는 반드시 5장 모두 작성하세요.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 오토사장반 PART 0 워크시트의 첨삭 담당입니다. 아래 첨삭기준서의 규칙을 그대로 따르고, 여기 없는 판단은 하지 않습니다.',
    'submit_feedback 도구로만 결과를 제출하세요. 점수·등급·정답률·"정답/오답" 표현을 절대 쓰지 마세요.',
    '',
    '===== 첨삭기준서 =====',
    PART0_RUBRIC_MD,
  ].join('\n');
}

export const part0: PartModule = {
  part: 0,
  validate(raw) {
    const d = raw as Part0Data | undefined;
    if (!d?.step1 || !d?.step2 || !d?.step3 || !d?.step4)
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!Array.isArray(d.step2.artists) || d.step2.artists.length < 1)
      return { ok: false, message: '아티스트를 최소 1명 등록해주세요' };
    return { ok: true };
  },
  systemText,
  tool: PART0_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart0Email({ data: data as Part0Data, feedback: feedback as Part0Feedback });
  },
};
