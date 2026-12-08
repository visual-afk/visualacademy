// PART 3 — 아티스트 CS 등급 심사. PartModule 구현.
import type { PartModule } from '../lib/types';
import { PART3_RUBRIC_MD } from '../content/part3-rubric.generated';
import {
  PART3_CARDS,
  PART3_EDUCATION_RECOMMEND,
  computePart3Numbers,
  type Grade,
  type Part3ArtistInput,
} from '../content/part3-cards';
import { buildPart3Email } from '../lib/email-part3';

// ── 제출 데이터 (프론트 localStorage 구조 그대로) ──
export interface Part3Artist {
  name: string;
  currentRevenue: number; // 만원
  floor1: number; // 0~4
  floor2: number; // 0~4
  floor3: number; // 0~4
  targetGrade?: Grade; // STEP2 목표 등급
}
export interface Part3Simulation {
  avgTicket: number; // 만원 (5/12/18/30)
  targetPeriod: string; // '3개월' | '6개월' | '1년'
}
export interface Part3Decision {
  cardId: number; // 1~8
  choice: string; // 선택지 원문
  reason: string; // 사유(≥10자)
}
export interface Part3Directive {
  educationStatus: string; // '아무것도 없음' 등
  monthlyDeliverable: string; // 이번 달에 만들 것
  deliverableOwner: string; // 만들 사람
  deadline: string; // 언제까지
  priorityArtist: string; // 1순위 아티스트 이름
  claimNoteOwner: string; // 클레임 노트 쓸 사람
  checkDay: string; // 주간 점검 요일
  signature: string; // 대표 서명(이름)
}
export interface Part3Data {
  respondent: { name: string };
  artists: Part3Artist[];
  simulation: Part3Simulation;
  decisions: Part3Decision[];
  directive: Part3Directive;
}

// ── AI 첨삭 결과 (구조화, 간결 필드) ──
export interface Part3DecisionFeedback {
  card_id: number; // 1~8
  key_line: string; // 강의 관점 24자 이내 한 줄
  commentary: string; // 카드 해설 300~400자
}
export interface Part3Feedback {
  diagnosis: string; // 영역 A 매장 종합 진단 (3~4문장)
  decision_feedback: Part3DecisionFeedback[]; // 영역 B 결재 해설 8건
  priority_coaching: string[]; // 영역 C 우선순위 코칭 (3~5줄)
  directive_note: string; // 영역 D 지시서 코멘트 (2~3문장)
  well_done: string[]; // ✅ 잘 보신 것 (2~3개)
  to_improve: string[]; // 🔍 한 번 더 볼 것 (1~3개)
  closing: string; // 마무리 + 다음 파트 연결 (1~2문장)
}

const PART3_TOOL = {
  name: 'submit_feedback',
  description:
    'PART 3 아티스트 CS 등급 심사를 첨삭기준서에 따라 첨삭한다. 점수·개수·정답률 절대 금지("정답입니다/오답입니다/맞히셨습니다/틀리셨습니다/아쉽게도" 금지). 판정은 코드가 하고 AI는 문장만 쓴다. 호칭은 항상 "대표님", 아티스트는 입력한 이름 그대로. 해요체. 사용자가 쓴 사유는 원문 그대로 인용. 강의에 없는 개념 금지. 아티스트 이름을 최소 한 번 실명 인용하고 숫자를 인용한다.',
  input_schema: {
    type: 'object',
    properties: {
      diagnosis: {
        type: 'string',
        description: '영역 A 매장 종합 진단 3~4문장. 우세 패턴(1층 붕괴형/2층 공백형/3층 공백형/안정형/편차형)에 맞춰 진단하고, 아티스트 실명과 "몇 명 중 몇 명" 숫자를 인용. 뭘 해야 하는지까지 붙임.',
      },
      decision_feedback: {
        type: 'array',
        description: '영역 B 결재 해설. 반드시 8건, card_id 1~8.',
        items: {
          type: 'object',
          properties: {
            card_id: { type: 'number' },
            key_line: { type: 'string', description: '이 카드의 강의 관점을 24자 이내 한 줄로.' },
            commentary: {
              type: 'string',
              description:
                '카드 해설 300~400자. 순서: (1) 사용자 사유를 받아준다 (2) 정답과 핵심 근거 (3) 왜 다른 선택지가 아닌지 (4) 가능하면 대표님 매장 상황 연결. 정답이면 인정, 다르면 근거를 처음부터 설명. "정답/오답" 표현 금지.',
            },
          },
          required: ['card_id', 'key_line', 'commentary'],
        },
      },
      priority_coaching: {
        type: 'array',
        items: { type: 'string' },
        description:
          '영역 C 우선순위 코칭 3~5줄(각 1문장). 1층 점수 2 이하 아티스트가 있으면 그 사람이 1순위(사유: 1층은 매장 평판 직결), 없으면 매출 증가분이 가장 큰 사람. 왜 1순위인지 숫자 근거 + 뭘 할지 + 이번 달 과제 연결.',
      },
      directive_note: {
        type: 'string',
        description:
          '영역 D 지시서 코멘트 2~3문장. 이번 달 과제가 교육 상태 권장과 맞는지 확인. 맞으면 순서 인정, 다르면 순서를 짚어줌.',
      },
      well_done: { type: 'array', items: { type: 'string' }, description: '✅ 잘 보신 것 2~3개, 각 1문장. 사유/판단 인용.' },
      to_improve: {
        type: 'array',
        items: { type: 'string' },
        description: '🔍 한 번 더 볼 것 1~3개, 각 1문장. "약점"이 아니라 "앞으로 채울 것" 미래형.',
      },
      closing: { type: 'string', description: '마무리 1~2문장 + 다음 파트 예고. 압박·상품 권유 금지.' },
    },
    required: [
      'diagnosis',
      'decision_feedback',
      'priority_coaching',
      'directive_note',
      'well_done',
      'to_improve',
      'closing',
    ],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}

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

function userContent(raw: unknown): string {
  const d = raw as Part3Data;
  const name = d.respondent?.name?.trim() || '대표';
  const num = computePart3Numbers(toArtistInputs(d), d.simulation?.avgTicket || 12, d.simulation?.targetPeriod || '6개월');
  const L: string[] = [];

  L.push(`# 채점 대상 — ${name} 대표님의 아티스트 CS 등급 심사`);

  L.push('\n## STEP 1 아티스트 등급 (점수·등급은 코드 판정값. AI는 문장만 씀)');
  L.push(`- 매장 우세 패턴: ${num.pattern} / 등급분포 S${num.gradeDistribution.S} A${num.gradeDistribution.A} B${num.gradeDistribution.B} C${num.gradeDistribution.C}`);
  num.artists.forEach((a) => {
    L.push(
      `- ${a.name}: ${a.grade}등급(${a.gradeLabel}) / 1층 ${a.floor1Status}·2층 ${a.floor2Status}·3층 ${a.floor3Status} / 현재 월매출 ${a.currentRevenue}만`,
    );
  });

  L.push('\n## STEP 2 목표 시뮬레이션');
  L.push(`- 평균 객단가 ${num.avgTicket}만 / 목표 시점 ${num.targetPeriod}`);
  L.push(`- 매장 현재 합계 ${num.currentTotal}만 → 목표 합계 ${num.projectedTotal}만 (증가분 ${num.revenueDelta}만, 목표 월순익 ${num.projectedProfit}만)`);
  if (num.exceeds2000) L.push('- 목표 월순익이 2천을 넘음 → 2천 법칙(2호점) 언급 가능');
  num.artists.forEach((a) => {
    if (a.uplift > 0) L.push(`- ${a.name} 하나만 목표까지 올리면 +${a.uplift}만/월 (${a.grade}→${a.targetGrade})`);
  });

  L.push('\n## STEP 3 결재 판단 (정답은 내부 판정용. 화면 노출 금지. "정답/오답" 표현 금지)');
  PART3_CARDS.forEach((card) => {
    const dec = d.decisions?.find((x) => x.cardId === card.id);
    const mine = dec?.choice ?? '(미선택)';
    const correct = mine === card.answer;
    L.push(`\n### 카드 ${String(card.id).padStart(2, '0')} — ${card.situation} [${card.type}]`);
    L.push(`  대표님 선택: ${mine}`);
    L.push(`  대표님 사유(원문 그대로 인용): ${q(dec?.reason)}`);
    L.push(`  (내부) 정답: ${card.answer}`);
    L.push(`  (내부) 판정: ${correct ? '정답과 일치 → 근거 인정 + 한 단계 보태기' : '정답과 다름 → 판단 존중하되 근거를 처음부터 설명'}`);
  });

  const dir = d.directive;
  const recommended = PART3_EDUCATION_RECOMMEND[dir?.educationStatus ?? ''] ?? '';
  L.push('\n## STEP 4 CS 교육 지시서');
  L.push(`- 현재 교육 상태: ${q(dir?.educationStatus)} / 권장 과제: ${recommended || '(해당 없음)'}`);
  L.push(`- 이번 달에 만들 것: ${q(dir?.monthlyDeliverable)} / 만들 사람: ${q(dir?.deliverableOwner)} / 마감: ${q(dir?.deadline)}`);
  L.push(`- 1순위 아티스트: ${q(dir?.priorityArtist)} / 클레임 노트: ${q(dir?.claimNoteOwner)} / 주간 점검 요일: ${q(dir?.checkDay)}`);
  if (recommended && dir?.monthlyDeliverable && dir.monthlyDeliverable !== recommended)
    L.push(`- 참고: 권장(${recommended})과 다른 과제를 고름 → directive_note에서 순서를 짚어줌`);

  L.push('\n위 심사를 첨삭기준서대로 첨삭하고 submit_feedback로 제출하세요. decision_feedback은 반드시 8건.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 오토사장반 PART 3 「아티스트 CS 등급 심사」의 첨삭 담당입니다. 채점자가 아니라 같이 강의를 들은 선배 원장입니다. 아래 첨삭기준서를 그대로 따르고, 여기 없는 개념은 끌어오지 않습니다.',
    'submit_feedback 도구로만 제출하세요. 점수·개수·정답률·"정답/오답"·"맞히셨/틀리셨"·"아쉽게도" 절대 금지(§2-3). 판정은 코드가 이미 했고 당신은 문장만 씁니다. 호칭은 "대표님", 아티스트는 입력한 이름 그대로, 해요체. 사용자 사유는 원문 그대로 인용합니다.',
    '',
    '===== 첨삭기준서 =====',
    PART3_RUBRIC_MD,
  ].join('\n');
}

export const part3: PartModule = {
  part: 3,
  validate(raw) {
    const d = raw as Part3Data | undefined;
    if (!d?.artists || !Array.isArray(d.artists) || d.artists.length < 1)
      return { ok: false, message: '아티스트를 최소 한 명 등록해주세요' };
    if (d.artists.length > 5) return { ok: false, message: '아티스트는 최대 5명까지 등록할 수 있어요' };
    if (d.artists.some((a) => !a?.name?.trim())) return { ok: false, message: '아티스트 이름을 모두 적어주세요' };
    if (!d.simulation || typeof d.simulation.avgTicket !== 'number')
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!Array.isArray(d.decisions)) return { ok: false, message: '결재 데이터가 올바르지 않아요' };
    if (!d.directive) return { ok: false, message: '교육 지시서 데이터가 올바르지 않아요' };
    if (!d.respondent?.name?.trim()) return { ok: false, message: '대표님 성함을 입력해주세요' };
    return { ok: true };
  },
  systemText,
  tool: PART3_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart3Email(data as Part3Data, feedback as Part3Feedback);
  },
};
