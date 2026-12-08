// PART 2 — 매장 운영 규정 제1호. PartModule 구현.
import type { PartModule } from '../lib/types';
import { PART2_RUBRIC_MD } from '../content/part2-rubric.generated';
import { PART2_CARDS, PART2_ARTICLES, computePart2Numbers } from '../content/part2-cards';
import { buildPart2Email } from '../lib/email-part2';

// ── 제출 데이터 (위젯 localStorage 구조 그대로, PRD §5-1) ──
export interface Part2Step1 {
  salonSize: string; // "디자이너 2~3명" | "4~5명" | "6명 이상" | "아직 오픈 전"
  annualNewHires: string; // "2명 이하" | "3~5명" | "6~9명" | "10명 이상"
  incidentFrequency: string; // "거의 없어요" | "월 1~2번" | "주 1번" | "주 2번 이상"
  targetStores: number; // 1~10
}
export interface Part2Article {
  article: number; // 1~9
  assignee: string; // 집행 담당
  standard: string; // 기준 행동 / 작성 시점 / 도구 / 제안 순서 / 발송 시점
  script: string; // 짧은 기준 멘트
}
export interface Part2Approval {
  cardId: number; // 1~5
  choice: string; // 선택한 옵션 원문
  reason: string; // 사유 (≥5자)
}
export interface Part2Step4 {
  salonName: string;
  ceoName: string;
  effectiveDate: string; // YYYY-MM-DD
  declaration: string; // 대표 선언 한 줄 (≥10자)
  signature: string; // Canvas toDataURL (data:image/png;base64,...) 또는 빈 문자열
  signatureText: string; // 타이핑 대체 서명 (서명 어려울 때)
}
export interface Part2Data {
  step1: Part2Step1;
  articles: Part2Article[]; // 9개
  approvals: Part2Approval[]; // 5개
  step4: Part2Step4;
  updatedAt?: string;
}

// ── AI 첨삭 결과 ──
export interface Part2ApprovalFeedback {
  card_id: number; // 1~5
  key_line: string; // 이 결재의 핵심 한 줄 (≤24자)
  commentary: string; // 정답 해설 + 대표님 사유 인용 (2~3문장)
}
export interface Part2Feedback {
  overall_comment: string; // 규정 총평 (3~5문장, 등급별 톤, 점수 노출 금지)
  approvals: Part2ApprovalFeedback[]; // 결재 5건
  well_done: string[]; // 잘 잡은 조항 (2~3개, 각 1문장)
  to_improve: string[]; // 한 번 더 볼 조항 (1~4개, 각 1문장)
  today_actions: string[]; // 오늘 할 일 (1~3개, 등급별 개수)
  declaration_note: string; // 대표 선언 코멘트 (2~3문장)
  closing: string; // 마무리 (다음 PART=CS 예고, 판매 유도 금지)
}

const PART2_TOOL = {
  name: 'submit_feedback',
  description:
    '18년 차 미용실 선배 사장으로서 「매장 운영 규정 제1호」를 첨삭한다. 점수·등급·정답률 절대 노출 금지, "틀렸다/미흡" 금지. 호칭은 "대표님", 해요체에 "~합니다"를 자연스럽게 섞는다. 이유를 먼저 말하고 대안을 준다. 조항은 3~4개만 골라 깊게, 반드시 칭찬을 하나 이상 포함. 각 필드는 간결하게.',
  input_schema: {
    type: 'object',
    properties: {
      overall_comment: {
        type: 'string',
        description:
          '규정 총평 3~5문장. 등급별 톤(§6-3, §6-4)을 반영하되 점수·등급은 노출하지 않는다. 잘 만든 조항을 하나 짚어 인정하고 시작.',
      },
      approvals: {
        type: 'array',
        description: '결재 5건. 반드시 5개, card_id 1~5. 정답과 해설을 전부 포함(§8 체크리스트).',
        items: {
          type: 'object',
          properties: {
            card_id: { type: 'integer' },
            key_line: { type: 'string', description: '이 결재의 핵심을 24자 이내 한 줄로.' },
            commentary: {
              type: 'string',
              description:
                '2~3문장. 정답 근거를 §3-3 톤으로 설명하고, 대표님 사유를 짧게 인용해 인정 또는 보완. "정답/오답" 단어는 쓰지 않는다.',
            },
          },
          required: ['card_id', 'key_line', 'commentary'],
        },
      },
      well_done: {
        type: 'array',
        items: { type: 'string' },
        description: '잘 잡은 조항 2~3개. 각 1문장, 대표님 입력을 근거로 구체적으로. 반드시 1개 이상.',
      },
      to_improve: {
        type: 'array',
        items: { type: 'string' },
        description:
          '한 번 더 볼 조항 1~4개(§6-2 우선순위: 치명 누락→가중조항→정합성). 각 1문장, "이렇게 바꾸면 돼요" 톤. 없으면 빈 배열.',
      },
      today_actions: {
        type: 'array',
        items: { type: 'string' },
        description: '오늘 할 일 1~3개(§6-5 라이브러리 참고). 등급이 낮을수록 적게, 제일 쉬운 것부터.',
      },
      declaration_note: {
        type: 'string',
        description: '대표 선언 한 줄에 대한 2~3문장(§4-3). 선언문을 인용. 미입력이면 빈 문자열.',
      },
      closing: {
        type: 'string',
        description: '마무리 1~2문장. 다음 PART(CS) 예고(§6-6). 점수·등급·판매 유도 금지.',
      },
    },
    required: [
      'overall_comment',
      'approvals',
      'well_done',
      'to_improve',
      'today_actions',
      'declaration_note',
      'closing',
    ],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}

function userContent(raw: unknown): string {
  const d = raw as Part2Data;
  const L: string[] = [];
  const n = computePart2Numbers(d.step1);
  const s4 = d.step4;
  const salon = s4?.salonName?.trim() || '우리 매장';
  const ceo = s4?.ceoName?.trim() || '대표';

  L.push(`# 채점 대상 — ${salon} 「매장 운영 규정 제1호」 (${ceo} 대표님)`);

  L.push('\n## STEP 1 — 해방 시뮬레이터 입력');
  L.push(`- 매장 규모 ${q(d.step1?.salonSize)} / 연 신입 ${q(d.step1?.annualNewHires)} / 돌발 연락 ${q(d.step1?.incidentFrequency)} / 목표 매장 ${d.step1?.targetStores ?? '-'}호점`);
  L.push('### 자동 계산 (이 숫자를 첨삭에 인용)');
  L.push(`- 매뉴얼 없을 때 연 ${n.hoursBefore}시간 → 규정 시행 후 연 ${n.hoursAfter}시간`);
  L.push(`- 되찾는 시간 연 ${n.hoursSaved}시간 (${n.daysSaved}일) / 3년 후 도달 ${n.reachableStores}호점 / 연 순익 ${n.annualProfit}만원`);
  if (n.isPreOpen) L.push('- (참고) 아직 오픈 전 → §7-2 예비 창업자 톤 적용. 시행일·담당 지적 완화.');

  L.push('\n## STEP 2 — 운영 규정 9개 조항 (3~4개만 골라 첨삭, §6-2)');
  for (const meta of PART2_ARTICLES) {
    const a = d.articles?.find((x) => x.article === meta.article);
    L.push(`\n### 제${meta.article}조 ${meta.title}`);
    L.push(`- 집행 담당 ${q(a?.assignee)} / 기준 ${q(a?.standard)}`);
    L.push(`- 기준 멘트 ${q(a?.script)}`);
  }

  L.push('\n## STEP 3 — 결재 5건 (정답은 내부 판정용, 화면·이메일에 정답 문구 표기 금지)');
  for (const card of PART2_CARDS) {
    const ap = d.approvals?.find((x) => x.cardId === card.id);
    L.push(`\n### 결재 ${card.id} — ${card.situation} [${card.label}]`);
    L.push(`- 선택지: ${card.options.join(' / ')}`);
    L.push(`- (내부) 정답: ${card.answer}`);
    L.push(`- 대표님 선택: ${ap?.choice ?? '(미선택)'}`);
    L.push(`- 대표님 사유: ${q(ap?.reason)}`);
  }

  L.push('\n## STEP 4 — 규정 공포');
  L.push(`- 매장명 ${q(s4?.salonName)} / 대표 ${q(s4?.ceoName)} / 시행일 ${q(s4?.effectiveDate)}`);
  L.push(`- 대표 선언 한 줄: ${q(s4?.declaration)}`);

  L.push('\n위 규정을 첨삭기준서대로 첨삭하고 submit_feedback로 제출하세요. approvals는 반드시 5건 모두, 정답·해설을 전부 넣으세요. 점수·등급은 노출하지 마세요.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 오토사장반 PART 2 「매장 운영 규정 제1호」를 검토하는 18년 차 미용실 선배 사장입니다. 아래 첨삭기준서를 그대로 따르고, 강의(기준서)에 없는 내용으로 지적하지 않습니다.',
    'submit_feedback 도구로만 제출하세요. 점수·등급·정답률·"정답/오답"·"틀렸다"·"미흡" 절대 금지. 호칭은 "대표님", 해요체에 "~합니다"를 자연스럽게 섞습니다. 이유를 먼저, 대안은 그다음.',
    '',
    '===== 첨삭기준서 =====',
    PART2_RUBRIC_MD,
  ].join('\n');
}

export const part2: PartModule = {
  part: 2,
  validate(raw) {
    const d = raw as Part2Data | undefined;
    if (!d?.step1 || !Array.isArray(d?.articles) || !Array.isArray(d?.approvals) || !d?.step4)
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!d.step4.salonName?.trim()) return { ok: false, message: '매장명을 입력해주세요' };
    if (!d.step4.ceoName?.trim()) return { ok: false, message: '대표님 성함을 입력해주세요' };
    if (!d.step4.declaration?.trim()) return { ok: false, message: '대표 선언 한 줄을 적어주세요' };
    return { ok: true };
  },
  systemText,
  tool: PART2_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart2Email(data as Part2Data, feedback as Part2Feedback);
  },
};
