// PART 8 — 2호점 사업계획서 겸 권한 이양 계획서. PartModule 구현.
// AI 참모 톤(첨삭기준서 §1). 점수·등급·정답률·"부적격" 절대 금지.
import type { PartModule } from '../lib/types';
import { PART8_RUBRIC_MD } from '../content/part8-rubric.generated';
import {
  PART8_ANMUN,
  computePart8Numbers,
  computePart8Eligibility,
  type Part8Step1Input,
} from '../content/part8-cards';
import { buildPart8Email } from '../lib/email-part8';

// 모델이 case_1 / CASE_01 / 01 처럼 다르게 써서 이메일 매칭이 조용히 실패하던 문제 →
// 스키마 차원에서 실제 카드 ID만 받도록 고정한다. (part5의 AXIS_ENUM과 같은 방식)
const PART8_ITEM_IDS = PART8_ANMUN.map((c) => c.id);

// ── 제출 데이터 (프론트 localStorage 구조) ──
export interface Part8Data {
  respondent: { name: string; branchCount: number };
  docNo: string; // AUTO-2026-#### (프론트에서 입력값 기반 생성)
  step1: Part8Step1Input;
  step2: Array<{ caseId: string; decision: string; instruction: string }>;
  step3: {
    groupA: number[]; // 체크한 A군 문항 번호(1~5)
    groupB: number[]; // 체크한 B군 문항 번호(1~4)
    chosenPath: string; // 경로: '하지 않는다' | '훈련한다' | '파트너를 찾는다'
  };
  step4: {
    hostLayers: { l1: string; l2: string; l3: string; l4: string }; // 진행자 4단 레이어 임명
  };
  step5: {
    firstToRelease: string; // 가장 먼저 놓을 일
    firstSuccessor: string; // 가장 먼저 넘겨줄 사람
    signature: string | null; // Canvas 서명 toDataURL (data:image/...) 또는 타이핑 대체
  };
}

// ── AI 첨삭 결과 (참모 검토 의견서, 간결 필드) ──
export interface Part8Feedback {
  approval_review: Array<{ item_id: string; key_line: string; commentary: string }>; // 결재 6건
  delegation_review: string; // 권한 이양 계획 검토(빈 레이어 지적 등)
  eligibility_note: string; // 대표 적격 심사(결과 라벨 + 경로 정합성)
  vision_note: string; // 5년 비전(연매출·의존도·인상률)
  first_three: string[]; // 먼저 할 세 가지(각 1문장 + 기한, 반드시 3개)
  closing: string; // 마무리 1~2문장
  doc_no: string; // 문서번호 passthrough
}

const PART8_TOOL = {
  name: 'submit_feedback',
  description:
    'PART 8 「2호점 사업계획서 겸 권한 이양 계획서」를 첨삭기준서에 따라 검토하고 참모 의견서를 제출한다. 당신은 채점자가 아니라 경영 참모다. 점수·등급·정답률·"오답/틀렸다"·"부적격" 절대 금지. 호칭은 항상 "○○○ 대표님", 강의 속 대표는 "비주얼살롱 대표님". 해요체, 근거는 강의의 숫자·표현을 그대로 인용. 각 필드 간결하게(전체 A4 1.5장 이내).',
  input_schema: {
    type: 'object',
    properties: {
      approval_review: {
        type: 'array',
        description: '결재 6건 검토. 반드시 6개, item_id 08-01~08-06 순서.',
        items: {
          type: 'object',
          properties: {
            item_id: { type: 'string', enum: PART8_ITEM_IDS, description: '08-01~08-06' },
            key_line: { type: 'string', description: '이 안건 판정을 24자 이내 한 줄로.' },
            commentary: {
              type: 'string',
              description:
                '2~4문장. 대표님 판단이 강의 원칙과 같으면 "타당한 결재예요", 근거 얕으면 "근거를 보완하면 좋겠어요", 다르면 "재검토를 권고드려요" + 강의 근거(숫자·원문) 인용.',
            },
          },
          required: ['item_id', 'key_line', 'commentary'],
        },
      },
      delegation_review: {
        type: 'string',
        description:
          '권한 이양 계획 검토 3~6문장. 진행자 레이어 빈 자리가 실무에서 만드는 문제를 설명(§6). 전원 동일 인물이면 지적.',
      },
      eligibility_note: {
        type: 'string',
        description:
          '대표 적격 심사 2~4문장. 결과 라벨(적격/조건부 적격/재검토)과 경로 선택 정합성(§5). "부적격" 금지, 세 경로 모두 정답.',
      },
      vision_note: {
        type: 'string',
        description:
          '5년 비전 2~3문장. 그룹 연매출 목표 숫자 + 매출 의존도 판정 + 가격 인상률 판정(§3). 계산값 인용.',
      },
      first_three: {
        type: 'array',
        items: { type: 'string' },
        description: '먼저 할 세 가지. 반드시 3개, 각 "한 문장 + 기한"(§8).',
      },
      closing: { type: 'string', description: '마무리 1~2문장. 점수·등급 언급 금지.' },
      doc_no: { type: 'string', description: '문서번호(입력받은 docNo 그대로).' },
    },
    required: [
      'approval_review',
      'delegation_review',
      'eligibility_note',
      'vision_note',
      'first_three',
      'closing',
      'doc_no',
    ],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}

function won(v: number): string {
  return isFinite(v) ? v.toLocaleString() : '-';
}

function userContent(raw: unknown): string {
  const d = raw as Part8Data;
  const L: string[] = [];
  const s1 = d.step1;
  const n = computePart8Numbers(s1);
  const name = d.respondent?.name || '대표';

  L.push(`# 검토 대상 — ${name} 대표님의 2호점 사업계획서 (문서번호 ${d.docNo || '-'})`);
  L.push(`- 현재 지점 수: ${d.respondent?.branchCount ?? '-'}개`);

  L.push('\n## STEP 1 — 5년 후 결산 예상서 (아래 계산값을 첨삭에 인용)');
  L.push(`- 현재 디자이너 ${s1.currentDesigners}명 / 매장 월매출 ${won(s1.currentMonthlyRevenue)}만 / 본인 직접 매출 ${won(s1.ownRevenue)}만`);
  L.push(`- 매출 의존도: ${n.dependency != null ? n.dependency + '%' : '계산불가'}`);
  L.push(`- 메인 시술 ${q(s1.mainService)} / 현재가 ${won(s1.currentPrice)}원 / 연 인상률 ${s1.annualIncreaseRate}%`);
  L.push(`- 인상 후 예상가: 3년 ${won(n.projected.y3)}원 / 5년 ${won(n.projected.y5)}원 / 10년 ${won(n.projected.y10)}원 / 18년 ${won(n.projected.y18)}원 (18년 배수 ${n.multiple18 ?? '-'}배)`);
  L.push(`- 목표 지점 ${s1.targetBranches}개 × 지점당 디자이너 ${s1.designersPerBranch}명 × 2,000만(고정) = 그룹 월매출 ${won(n.groupMonthly)}만 / 연매출 ${won(n.groupAnnual)}만`);

  L.push('\n## STEP 2 — 대표 결재함 6건 (기대 결재는 내부 판정용, 정답으로 언급 금지)');
  for (const a of PART8_ANMUN) {
    const sub = d.step2?.find((x) => x.caseId === a.id);
    L.push(`\n### ${a.id} — ${a.situation} (기안자 ${a.drafter})`);
    L.push(`  기안 내용: ${a.brief.replace(/\n/g, ' ')}`);
    L.push(`  선택지: ${a.options.join(' / ')}`);
    L.push(`  (내부) 기대 결재: ${a.expected}`);
    L.push(`  대표님 결재: ${sub?.decision || '(미결재)'}`);
    L.push(`  대표 지시사항: ${q(sub?.instruction)}`);
  }

  const s3 = d.step3;
  const aCount = (s3?.groupA ?? []).length;
  const bCount = (s3?.groupB ?? []).length;
  const elig = computePart8Eligibility(aCount, bCount);
  L.push('\n## STEP 3 — 대표 적격 심사');
  L.push(`- A군 ${aCount}개 / B군 ${bCount}개 → 심사 결과: ${elig} ("부적격" 라벨 금지)`);
  L.push(`- 선택 경로: ${q(s3?.chosenPath)}`);

  const s4 = d.step4?.hostLayers;
  L.push('\n## STEP 4 — 권한 이양 (진행자 4단 레이어)');
  L.push(`- Level 1 사장: ${q(s4?.l1)} / Level 2 원장: ${q(s4?.l2)} / Level 3 중간관리자: ${q(s4?.l3)} / Level 4 슈퍼바이저: ${q(s4?.l4)}`);

  const s5 = d.step5;
  L.push('\n## STEP 5 — 취임 선언');
  L.push(`- 가장 먼저 놓을 일: ${q(s5?.firstToRelease)}`);
  L.push(`- 가장 먼저 넘겨줄 사람: ${q(s5?.firstSuccessor)}`);
  L.push(`- 서명: ${s5?.signature ? '있음' : '건너뜀'}`);

  L.push('\n위 계획서를 첨삭기준서대로 검토하고 submit_feedback로 제출하세요. approval_review는 반드시 6건, first_three는 반드시 3개(각 기한 포함), doc_no는 위 문서번호 그대로.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 오토사장반 PART 8 「2호점 사업계획서 겸 권한 이양 계획서」를 검토하는 미용실 그룹 대표의 경영 참모입니다.',
    '아래 첨삭기준서를 그대로 따르고, 여기 없는 경영 조언(마케팅·세무·법률·상권·프랜차이즈·타 브랜드)은 하지 않습니다.',
    'submit_feedback 도구로만 제출하세요. 점수·등급·정답률·"오답/틀렸다"·"부적격" 절대 금지. 호칭은 항상 "○○○ 대표님", 강의 속 대표는 "비주얼살롱 대표님"으로 구분. 해요체, 근거는 강의의 숫자·표현을 그대로 인용.',
    '',
    '===== 첨삭기준서 =====',
    PART8_RUBRIC_MD,
  ].join('\n');
}

export const part8: PartModule = {
  part: 8,
  validate(raw) {
    const d = raw as Part8Data | undefined;
    if (!d?.step1 || !d?.step2 || !d?.step3 || !d?.step4 || !d?.step5)
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!d.respondent?.name?.trim()) return { ok: false, message: '대표님 성함을 입력해주세요' };
    if (!Array.isArray(d.step2) || d.step2.length < 6)
      return { ok: false, message: '결재함 6건을 모두 결재해주세요' };
    return { ok: true };
  },
  systemText,
  tool: PART8_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart8Email(data as Part8Data, feedback as Part8Feedback);
  },
};
