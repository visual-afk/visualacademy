// PART 1 — 대표 취임 기획서. PartModule 구현.
import type { PartModule } from '../lib/types';
import { PART1_RUBRIC_MD } from '../content/part1-rubric.generated';
import { PART1_CASES, computePart1Numbers } from '../content/part1-cards';
import { buildPart1Email } from '../lib/email-part1';

// 모델이 case_1 / CASE_01 / 01 처럼 다르게 써서 이메일 매칭이 조용히 실패하던 문제 →
// 스키마 차원에서 실제 카드 ID만 받도록 고정한다. (part5의 AXIS_ENUM과 같은 방식)
const PART1_CASE_IDS = PART1_CASES.map((c) => c.id);

// ── 제출 데이터 ──
export interface Part1Data {
  respondent: { name: string };
  article1: { designerCount: number; currentMonthlyIncome: number; currentWeeklyHours: number };
  article2: { cases: Array<{ id: string; choice: string; answers: string[] }> };
  article3: {
    designerName: string;
    ageGender: string;
    signatureService: string;
    targetCustomer: string;
    characterOneline: string;
    instaConcept: string;
    goal6m: number | null;
    goal12m: number | null;
    stuckChips: string[];
    stuckText: string;
  };
  article4: {
    mindsetWhy: string;
    hiringChannel: string;
    hiringCriteria: string;
    systemTop3: string[];
    designerPlan: string;
    dataWeekly: string[];
    expansionThreshold: number | null;
  };
}

// ── AI 첨삭 결과 ──
export interface Part1Feedback {
  article1_comment: string;
  cases: Array<{ case_id: string; key_line: string; comment: string }>;
  article3_comment: string;
  article4_comment: string;
  judgment_type: string;
  already_sharp: string[];
  next_to_fill: string[];
  overall_comment: string;
}

const PART1_TOOL = {
  name: 'submit_feedback',
  description:
    'PART 1 대표 취임 기획서를 첨삭기준서에 따라 첨삭한다. 점수·등급·정답/오답 절대 금지. 판단을 뒤집지 말고 "강의 관점"을 하나 얹는다. 호칭은 항상 "대표님", 해요체, 각 항목에 대표님이 쓴 표현을 최소 1회 인용. 간결하게.',
  input_schema: {
    type: 'object',
    properties: {
      article1_comment: { type: 'string', description: '제1조(사업 규모) 코멘트 3~5문장. 연 순이익·시간 배수를 인용.' },
      cases: {
        type: 'array',
        description: '제2조 5개 케이스. 반드시 5개, case_id case_01~case_05.',
        items: {
          type: 'object',
          properties: {
            case_id: { type: 'string', enum: PART1_CASE_IDS, description: '카드 ID' },
            key_line: { type: 'string', description: '이 케이스의 강의 관점을 24자 이내 한 줄로.' },
            comment: { type: 'string', description: '3~4문장. 대표님 판단 존중 + 강의 관점 병렬 + 개념 1개 연결.' },
          },
          required: ['case_id', 'key_line', 'comment'],
        },
      },
      article3_comment: { type: 'string', description: '제3조(1호 아티스트) 코멘트 3~5문장. 정렬(시그니처·타겟·캐릭터) 확인.' },
      article4_comment: { type: 'string', description: '제4조(업무 범위) 코멘트 3~5문장. 육각형 중 가장 선명한 항목 1개 짚기.' },
      judgment_type: {
        type: 'string',
        enum: ['구조형', '직관형', '신중형', '공격형', '사람형'],
        description: '제2조 응답 패턴으로 분류(우열 없음, 긍정 프레이밍용).',
      },
      already_sharp: { type: 'array', items: { type: 'string' }, description: '이미 선명한 것 2~3개, 각 1문장. 답변 인용.' },
      next_to_fill: { type: 'array', items: { type: 'string' }, description: '다음에 채울 것 1~3개, 각 1문장. "약점" 아닌 "앞으로 채울 것" 미래형.' },
      overall_comment: { type: 'string', description: '종합 코멘트 4~6문장. 인상적 지점 인용 + 강의 핵심문장 + PART 2 예고.' },
    },
    required: [
      'article1_comment', 'cases', 'article3_comment', 'article4_comment',
      'judgment_type', 'already_sharp', 'next_to_fill', 'overall_comment',
    ],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}

function userContent(raw: unknown): string {
  const d = raw as Part1Data;
  const L: string[] = [];
  const n = computePart1Numbers(d.article1);
  L.push(`# 채점 대상 — ${d.respondent?.name || '대표'} 대표님 취임 기획서`);

  L.push('\n## 제1조 사업 규모');
  L.push(`- 아티스트 ${d.article1.designerCount}명 / 현재 월수입 ${d.article1.currentMonthlyIncome}만원 / 주 ${d.article1.currentWeeklyHours}시간`);
  L.push(`- 계산: 월매출 ${n.monthlyRevenue}만 / 월순익 ${n.monthlyProfit}만 / 연순익 ${n.annualProfit}만 / 대표 시급 배수 ${n.multiplier ?? '계산불가'}`);

  L.push('\n## 제2조 대표 판단 (정답 표시 금지, 강의 관점만 병렬)');
  for (const card of PART1_CASES) {
    const a = d.article2?.cases?.find((x) => x.id === card.id);
    L.push(`\n### ${card.id} — ${card.situation}`);
    L.push(`  상황: ${card.prompt.replace(/\n/g, ' ')}`);
    if (card.options.length) {
      L.push(`  선택지: ${card.options.join(' / ')}`);
      L.push(`  대표님 선택: ${a?.choice ?? '(미선택)'}`);
      L.push(`  근거: ${q((a?.answers ?? [])[0])}`);
    } else {
      (card.questions ?? []).forEach((qq, i) => L.push(`  ${qq} ${q((a?.answers ?? [])[i])}`));
    }
  }

  const a3 = d.article3;
  L.push('\n## 제3조 1호 아티스트');
  L.push(`- 활동명 ${q(a3?.designerName)} / 시그니처 ${q(a3?.signatureService)} / 타겟 ${q(a3?.targetCustomer)}`);
  L.push(`- 한 줄 캐릭터 ${q(a3?.characterOneline)} / 인스타 ${q(a3?.instaConcept)}`);
  L.push(`- 목표 6개월 ${a3?.goal6m ?? '-'} / 12개월 ${a3?.goal12m ?? '-'}`);
  L.push(`- 막혔을 때 볼 것(사장 육각형): ${(a3?.stuckChips ?? []).join('·') || '-'} / ${q(a3?.stuckText)}`);

  const a4 = d.article4;
  L.push('\n## 제4조 대표 업무 범위');
  L.push(`- 이 일을 하려는 이유: ${q(a4?.mindsetWhy)}`);
  L.push(`- 채용 채널/기준: ${q(a4?.hiringChannel)} / ${q(a4?.hiringCriteria)}`);
  L.push(`- 시스템 3개: ${(a4?.systemTop3 ?? []).filter(Boolean).join(', ') || '-'}`);
  L.push(`- 아티스트가 2천 벌려면: ${q(a4?.designerPlan)}`);
  L.push(`- 주간 확인 숫자: ${(a4?.dataWeekly ?? []).filter(Boolean).join(', ') || '-'}`);
  L.push(`- 2호점 기준: ${a4?.expansionThreshold ?? '(미입력)'}만원`);

  L.push('\n위 기획서를 첨삭기준서대로 첨삭하고 submit_feedback로 제출하세요. cases는 반드시 5개.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 오토사장반 PART 1 「대표 취임 기획서」의 첨삭 담당입니다. 아래 첨삭기준서를 그대로 따르고, 여기 없는 개념은 끌어오지 않습니다.',
    'submit_feedback 도구로만 제출하세요. 점수·등급·정답률·"정답/오답"·"틀렸다" 절대 금지. 호칭은 항상 "대표님", 해요체.',
    '',
    '===== 첨삭기준서 =====',
    PART1_RUBRIC_MD,
  ].join('\n');
}

export const part1: PartModule = {
  part: 1,
  validate(raw) {
    const d = raw as Part1Data | undefined;
    if (!d?.article1 || !d?.article2 || !d?.article3 || !d?.article4)
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!d.respondent?.name?.trim()) return { ok: false, message: '대표님 성함을 입력해주세요' };
    return { ok: true };
  },
  systemText,
  tool: PART1_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart1Email(data as Part1Data, feedback as Part1Feedback);
  },
};
