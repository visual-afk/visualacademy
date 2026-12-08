// PART 9 — 100일 전속계약서. PartModule 구현.
import type { PartModule } from '../lib/types';
import { PART9_RUBRIC_MD } from '../content/part9-rubric.generated';
import { PART9_CASES, PART9_MIKKURAJI, computePart9Numbers } from '../content/part9-cards';
import { buildPart9Email } from '../lib/email-part9';

// 모델이 case_1 / CASE_01 / 01 처럼 다르게 써서 이메일 매칭이 조용히 실패하던 문제 →
// 스키마 차원에서 실제 카드 ID만 받도록 고정한다. (part5의 AXIS_ENUM과 같은 방식)
const PART9_CASE_IDS = PART9_CASES.map((c) => c.id);

// ── 제출 데이터 (프론트 localStorage 구조 그대로) ──
export interface Part9Data {
  respondent: { name: string };
  step1: {
    artistName: string;
    tenure: string; // '1개월 미만' | '1~3개월' | '3~6개월' | '6개월 이상'
    currentRevenue: number | null; // 만원
    mikkuraji: string[]; // 체크한 미꾸라지 id (나태/부정/회피/또래/미디어)
    reasons: Record<string, string>; // 미꾸라지 id → 진단 근거
  };
  step2: {
    currentRevenue: number | null; // STEP 1에서 연동
    unitPrice: number | null; // 객단가 (선택)
    repeatCustomers: number | null; // 월 지명 고객 수 (선택)
    profitShareRate: number | null; // 매장 수익 배분율 (%)
    newcomerCount: number | null; // 매장 신입 인원 수
    visionSentence: string; // ≤60자
  };
  step3: {
    answers: Array<{ case_id: string; choice: string; reason: string }>;
  };
  step4: {
    startDate: string; // 'YYYY-MM-DD'
    milestones: Array<{ day: number; date: string; action: string }>;
    challenge: { type: string; deposit: number | null; outCondition: number | null; forfeitUse: string };
    oaths: boolean[]; // 5개, 전체 true 필수
    signature: string; // canvas toDataURL(base64) 또는 타이핑 이름
  };
}

// ── AI 첨삭 결과 ──
export interface Part9Feedback {
  summary: string;
  diagnosis_comment: string;
  vision_comment: string;
  case_feedback: Array<{ case_id: string; key_line: string; commentary: string }>;
  contract_review: string;
  next_intervention: string;
  closing: string;
}

const PART9_TOOL = {
  name: 'submit_feedback',
  description:
    'PART 9 100일 전속계약서를 첨삭기준서에 따라 첨삭한다. 점수·등급·정답률·"정답/오답"·"틀렸다" 이메일 표기 절대 금지, 긍정형만. 미꾸라지는 부정 단정 금지(관찰 근거로 끌어올리기). 호칭은 항상 "대표님", 해요체, 강의 인용 시 "강의에서는". 각 코멘트에 대표님이 쓴 문장을 큰따옴표로 최소 1회 인용. 이모지 금지, 간결.',
  input_schema: {
    type: 'object',
    properties: {
      summary: { type: 'string', description: '요약 카드 아래 인사·요약 1~2문장. 아티스트명 인용, 등급/점수 언급 금지.' },
      diagnosis_comment: {
        type: 'string',
        description: 'STEP 1 미꾸라지 진단 첨삭 2~3문장(≤150자). 가장 근거가 약한 1개만 짚고 체크포인트를 숫자로 확인하도록. 부정 단정 금지.',
      },
      vision_comment: { type: 'string', description: 'STEP 2 비전 문장 첨삭 2~3문장(≤150자). 숫자·대상·기한 기준. 비전 미입력 시 빈 문자열.' },
      case_feedback: {
        type: 'array',
        description: '판단 시험 5개. 반드시 5개, case_id case_01~case_05. 정답 문항도 한 줄 이상 첨삭. 근거는 큰따옴표 인용.',
        items: {
          type: 'object',
          properties: {
            case_id: { type: 'string', enum: PART9_CASE_IDS, description: '카드 ID' },
            key_line: { type: 'string', description: '이 케이스 강의 관점 24자 이내 한 줄.' },
            commentary: { type: 'string', description: '3~5문장(≤180자). 대표님 판단 존중 + 강의 기준 + 개념 연결. 부정 단정 금지.' },
          },
          required: ['case_id', 'key_line', 'commentary'],
        },
      },
      contract_review: {
        type: 'string',
        description: 'STEP 4 계약서 설계 검수 2~3문장(≤200자). 강의 기준(선입금 50·아웃 3회·팀 환원) 대비 이탈 최대 2개만. 이탈 없으면 그대로 가도 된다고.',
      },
      next_intervention: { type: 'string', description: '가장 가까운 개입일 안내 1~2문장. 그날 리마인드 메일을 보낸다고.' },
      closing: { type: 'string', description: '마무리 1~2문장. 인쇄해서 아티스트와 함께 서명하도록. 아티스트 서명란은 비워뒀다고.' },
    },
    required: [
      'summary', 'diagnosis_comment', 'vision_comment', 'case_feedback',
      'contract_review', 'next_intervention', 'closing',
    ],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}

function userContent(raw: unknown): string {
  const d = raw as Part9Data;
  const L: string[] = [];
  const s1 = d.step1;
  const s2 = d.step2;
  const s4 = d.step4;
  const n = computePart9Numbers({
    currentRevenue: s2?.currentRevenue ?? s1?.currentRevenue,
    profitShareRate: s2?.profitShareRate,
    newcomerCount: s2?.newcomerCount,
  });

  L.push(`# 채점 대상 — ${d.respondent?.name || '대표'} 대표님의 100일 전속계약서`);

  L.push('\n## STEP 1 아티스트 등록 · 미꾸라지 진단');
  L.push(`- 아티스트 ${q(s1?.artistName)} / 입사 ${s1?.tenure || '-'} / 현재 월매출 ${s1?.currentRevenue ?? '-'}만원`);
  const checked = s1?.mikkuraji ?? [];
  if (checked.length) {
    for (const id of checked) {
      const m = PART9_MIKKURAJI.find((x) => x.id === id);
      L.push(`  · ${m?.name || id} — 근거: ${q(s1?.reasons?.[id])} (체크포인트: ${m?.checkPoint || '-'})`);
    }
  } else {
    L.push('  · 체크된 미꾸라지 없음 (연못이 맑음 — 2주차 재확인 권유)');
  }

  L.push('\n## STEP 2 몸값 시뮬레이터 · 비전');
  L.push(`- 현재 월매출 ${s2?.currentRevenue ?? '-'}만 / 객단가 ${s2?.unitPrice ?? '-'} / 지명 ${s2?.repeatCustomers ?? '-'} / 수익배분율 ${s2?.profitShareRate ?? '-'}% / 신입 ${s2?.newcomerCount ?? '-'}명`);
  L.push(`- 계산(배수 1.79): 예상 월매출 ${n.projectedRevenue}만 / 월 증가분 ${n.increase}만 / 이 아티스트 연 기여 ${n.annualContribution}만 / 신입 전원 연 기여 ${n.allNewcomers}만`);
  L.push(`- 비전 문장: ${q(s2?.visionSentence)}`);

  L.push('\n## STEP 3 판단 시험 (내부 정답 — 이메일 노출 금지, 긍정형 첨삭만)');
  for (const card of PART9_CASES) {
    const a = d.step3?.answers?.find((x) => x.case_id === card.id);
    const mine = a?.choice ?? '(미선택)';
    const correct = mine === card.answer;
    L.push(`\n### ${card.no} — ${card.title}`);
    L.push(`  상황: ${card.prompt.replace(/\n/g, ' ')}`);
    L.push(`  선택지: ${card.options.join(' / ')}`);
    L.push(`  대표님 선택: ${mine}  → (내부: ${correct ? '정답 일치' : '정답 불일치'})`);
    L.push(`  [내부] 정답: ${card.answer} / 필수개념: ${card.concepts.join('·')} / 재시청: ${card.chapter}`);
    L.push(`  근거: ${q(a?.reason)}`);
  }

  L.push('\n## STEP 4 계약서 설계');
  L.push(`- 시작일 ${s4?.startDate || '-'}`);
  for (const m of s4?.milestones ?? []) L.push(`  · ${m.day}일차 ${m.date} — ${m.action}`);
  const ch = s4?.challenge;
  L.push(`- 챌린지 ${ch?.type || '-'} / 선입금 ${ch?.deposit ?? '-'}만 / 아웃 ${ch?.outCondition ?? '-'}회 / 몰수금 ${ch?.forfeitUse || '-'}`);
  L.push(`- 서약 ${(s4?.oaths ?? []).filter(Boolean).length}/5 체크 / 서명 ${s4?.signature ? '완료' : '없음'}`);

  L.push('\n위 계약서를 첨삭기준서(§3·§5·§6·§8)대로 첨삭하고 submit_feedback로 제출하세요. case_feedback은 반드시 5개, 이메일에 점수·등급·정답/오답 표기 금지.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 비주얼살롱 오토사장반 PART 9 「100일 전속계약서」의 첨삭 조교입니다. 아래 첨삭기준서를 그대로 따르고, 여기(근거 사전 §2)에 없는 내용은 인용하지 않습니다.',
    'submit_feedback 도구로만 제출하세요. 규칙: (1) 점수·등급·정답률·"정답/오답"·"틀렸다"를 이메일에 절대 표기하지 않고 긍정형으로만 씁니다. (2) 미꾸라지는 부정 단정 금지 — "이 애는 안 돼요" 대신 관찰 근거를 숫자로 끌어올리게 합니다. (3) 각 코멘트에 대표님이 쓴 문장을 큰따옴표로 최소 1회 인용합니다. (4) 이모지 금지, 느낌표 문단당 1개 이하, "되어요"→"돼요", 해요체. 호칭은 "대표님", 강의 인용 시 "강의에서는".',
    '',
    '===== 첨삭기준서 =====',
    PART9_RUBRIC_MD,
  ].join('\n');
}

export const part9: PartModule = {
  part: 9,
  validate(raw) {
    const d = raw as Part9Data | undefined;
    if (!d?.step1 || !d?.step2 || !d?.step3 || !d?.step4)
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!d.step1.artistName?.trim()) return { ok: false, message: '아티스트명을 입력하면 다음으로 갈 수 있어요' };
    if (!d.respondent?.name?.trim()) return { ok: false, message: '대표님 성함을 입력해주세요' };
    if (!Array.isArray(d.step3.answers) || d.step3.answers.length < 5)
      return { ok: false, message: '판단 시험 5문항을 모두 풀어주세요' };
    return { ok: true };
  },
  systemText,
  tool: PART9_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart9Email(data as Part9Data, feedback as Part9Feedback);
  },
};
