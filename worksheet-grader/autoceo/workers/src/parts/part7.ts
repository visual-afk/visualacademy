// PART 7 — VS-100 「100일 챌린지 계약서」. PartModule 구현.
// AI는 채점관이 아니라 비주얼살롱 본사 교육팀 담당자. 점수·등급·정답률 금지.
import type { PartModule } from '../lib/types';
import { PART7_RUBRIC_MD } from '../content/part7-rubric.generated';
import { PART7_CASES, computePart7Numbers } from '../content/part7-cards';
import { buildPart7Email } from '../lib/email-part7';

// 모델이 case_1 / CASE_01 / 01 처럼 다르게 써서 이메일 매칭이 조용히 실패하던 문제 →
// 스키마 차원에서 실제 카드 ID만 받도록 고정한다. (part5의 AXIS_ENUM과 같은 방식)
const PART7_CASE_IDS = PART7_CASES.map((c) => c.id);

// ── 제출 데이터 (프론트 localStorage 구조 그대로) ──
export type Part7Rank = '인턴' | '디자이너' | '에이스';

export interface Part7Step1 {
  agencyName: string; // 소속사 이름
  ceoName: string; // 대표이사 이름
  artistName: string; // 아티스트 이름(별명 가능)
  rank: Part7Rank; // 현재 직급
  followers: number | null; // 현재 인스타 팔로워 (선택)
  revenue: number | null; // 현재 월매출 만원 (선택)
}
export interface Part7LineupSlot {
  name: string; // 아티스트명 (미정 가능)
  signature: string; // 시그니처 시술
}
export interface Part7Step2 {
  lineup: Part7LineupSlot[]; // 3~5 슬롯 (1호 = step1 아티스트 자동)
}
// 판단 카드 답변. case_03·05는 choice 없이 reason(대사/판단)만.
// case_04는 doRatio/avoidRatio(합 100) + reason.
export interface Part7CaseAnswer {
  id: string; // case_01..case_05
  choice: string; // 객관식 선택 원문 ('' = 서술형)
  reason: string; // 근거 / 대사 / 판단
  doRatio?: number; // case_04 해야 할 것 비중 %
  avoidRatio?: number; // case_04 하지 말 것 비중 %
}
export interface Part7Step3 {
  cases: Part7CaseAnswer[]; // 5개
}
export interface Part7Article1Item {
  item: string; // 해야 할 것
  perWeek: number | null; // 주 몇 회
}
export interface Part7Article2Item {
  item: string; // 하지 말 것
  value: string; // 기준 수치 (숫자 필수)
}
export interface Part7Step4 {
  article1: Part7Article1Item[]; // 해야 할 것 (min 3, max 5)
  article2: Part7Article2Item[]; // 하지 말 것 (3개, 각 수치 필수)
  article3: {
    deposit: number; // 선입금액 (원)
    forfeitCount: number; // 몰수 기준 (회)
    forfeitUse: string; // 몰수 시 사용처
    prize: number; // 완주 시 상금 (원)
  };
  article4: {
    targetFollowers: number | null; // 100일 후 목표 팔로워
    targetRevenue: number | null; // 100일 후 목표 월매출 (만원)
    startDate: string; // 시작일 YYYY-MM-DD
    endDate: string; // 종료일 = 시작일 + 100일
  };
}
export interface Part7Data {
  step1: Part7Step1;
  step2: Part7Step2;
  step3: Part7Step3;
  step4: Part7Step4;
  project_code: string; // 'VS-100-XXXX' (클라이언트 생성)
  updatedAt?: string;
}

// ── AI 첨삭 결과 (본사 담당자 톤. 점수/등급 없음) ──
export interface Part7Feedback {
  greeting: string; // 인사 + 프로젝트 코드 (2~3문장)
  registration_summary?: string; // 등록 정보 한 줄 코멘트 (선택, 평가 금지)
  case_feedback: Array<{ case_id: string; key_line: string; commentary: string }>; // 5개
  contract_review: {
    article1: string; // 제1조 코멘트 (문제없으면 빈 문자열)
    article2: string; // 제2조 코멘트 (수치 없으면 재작성 요청)
    article3: string; // 제3조 코멘트
    article4: string; // 제4조 코멘트
  };
  deposit_note: string; // 선입금 필수 고지 문구
  next_action: string; // 다음 액션 (서명 안내 또는 재작성 안내)
  project_code: string; // passthrough
}

const PART7_TOOL = {
  name: 'submit_feedback',
  description:
    'VS-100 「100일 챌린지 계약서」를 첨삭기준서에 따라 검토한다. 당신은 채점관이 아니라 비주얼살롱 본사 교육팀 담당자다. 점수·등급·정답률·"정답/오답/틀렸다" 절대 금지. 호칭은 항상 "대표님", 해요체·능동형·긍정형. 각 문단 최대 3문장, 카드 피드백은 3~5문장. 재작성 요청은 CASE 03(숫자 없는 대사)과 제2조(수치 없는 항목)에만 한다.',
  input_schema: {
    type: 'object',
    properties: {
      greeting: {
        type: 'string',
        description: '인사 + 프로젝트 코드 안내 2~3문장. "{대표이사}님, 안녕하세요. 비주얼살롱 본사예요." + 아티스트 이름 + 프로젝트 코드.',
      },
      registration_summary: {
        type: 'string',
        description: '등록 정보에 대한 한 줄 코멘트(선택). 평가하지 않음. 없으면 빈 문자열.',
      },
      case_feedback: {
        type: 'array',
        description: '판단 카드 5개. 반드시 5개, case_id case_01~case_05. ✅는 짧게, ▲·✕는 3~5문장.',
        items: {
          type: 'object',
          properties: {
            case_id: { type: 'string', enum: PART7_CASE_IDS, description: '카드 ID' },
            key_line: { type: 'string', description: '이 카드 핵심을 24자 이내 한 줄로. 점수/등급 표현 금지.' },
            commentary: { type: 'string', description: '3~5문장. 대표님 답변 인용 + 강의 관점 연결.' },
          },
          required: ['case_id', 'key_line', 'commentary'],
        },
      },
      contract_review: {
        type: 'object',
        description: '계약서 제1~4조 검토. 문제없는 조항은 빈 문자열. CASE 03·제2조 외에는 재작성 요청 금지.',
        properties: {
          article1: { type: 'string', description: '제1조(해야 할 것) 코멘트. 직급 정합성·주 몇 회 확인. 문제없으면 "".' },
          article2: { type: 'string', description: '제2조(하지 말 것) 코멘트. 각 항목 수치 확인. 수치 없으면 재작성 요청 문안.' },
          article3: { type: 'string', description: '제3조(선입금) 코멘트. 금액 평가 금지. 몰수 기준 1회/10회↑/0원일 때만 짚음.' },
          article4: { type: 'string', description: '제4조(100일 후 목표) 코멘트. 목표가 현재보다 낮거나 10배↑일 때만 짚음. 문제없으면 "".' },
        },
        required: ['article1', 'article2', 'article3', 'article4'],
      },
      deposit_note: {
        type: 'string',
        description: '선입금 필수 고지 문구. "선입금 구조는 강의에서 제안한 설계안이에요. 실제로 적용하기 전에 매장 상황과 관련 법령을 확인해 주세요. 근로자와 프리랜서에 따라 적용 방식이 달라질 수 있어요." 그대로.',
      },
      next_action: {
        type: 'string',
        description: '다음 액션 2~4문장. 재작성이 없으면 계약서 인쇄·서명 안내 + "너 하루에 할 분량을 내일로 미루지만 않아도 우리는 성공할 수 있다." 재작성이 필요하면 수정할 곳만 목록으로.',
      },
      project_code: { type: 'string', description: '제출된 프로젝트 코드를 그대로.' },
    },
    required: ['greeting', 'case_feedback', 'contract_review', 'deposit_note', 'next_action', 'project_code'],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}

function userContent(raw: unknown): string {
  const d = raw as Part7Data;
  const s1 = d.step1;
  const n = computePart7Numbers({
    followers: s1?.followers ?? null,
    revenue: s1?.revenue ?? null,
    lineupCount: (d.step2?.lineup ?? []).filter((x) => (x?.name ?? '').trim() && (x?.name ?? '').trim() !== '미정').length,
  });
  const L: string[] = [];
  L.push(`# 검토 대상 — VS-100 「100일 챌린지 계약서」 (${d.project_code || 'VS-100-XXXX'})`);

  L.push('\n## STEP 1 소속 아티스트 등록 (필수값 확인만, 내용 평가 금지)');
  L.push(`- 소속사 ${q(s1?.agencyName)} / 대표이사 ${q(s1?.ceoName)} / 아티스트 ${q(s1?.artistName)} (${s1?.rank ?? '-'})`);
  L.push(`- 현재 팔로워 ${s1?.followers ?? '(미입력)'} / 월매출 ${s1?.revenue ?? '(미입력)'}만원`);
  L.push(`- 직급별 100일 초점: 인턴=빼기 / 디자이너=복구 / 에이스=더하기 → 이 직급(${s1?.rank ?? '-'})과 계약서가 어긋나면 짚어줄 것.`);

  L.push('\n## STEP 2 성장 시뮬레이터 (계산 검증만, 목표 수치 평가 금지)');
  const pj = n.projection;
  L.push(`- 팔로워: 지금 ${pj.followers.now ?? '-'} → 100일 ${pj.followers.d100 ?? '-'} → 1년 ${pj.followers.y1 ?? '-'} → 2년 ${pj.followers.y2 ?? '-'}`);
  L.push(`- 월매출(만): 지금 ${pj.revenue.now ?? '-'} → 100일 ${pj.revenue.d100 ?? '-'} → 1년 ${pj.revenue.y1 ?? '-'} → 2년 ${pj.revenue.y2 ?? '-'}`);
  L.push(`- 라인업 ${n.lineup.count}명 → 월매출 ${n.lineup.monthlyRevenue}만 / 월 순익 ${n.lineup.monthlyProfit}만`);
  const emptySig = (d.step2?.lineup ?? []).some((x) => (x?.name ?? '').trim() && !(x?.signature ?? '').trim());
  if (emptySig) L.push('- (주의) 아티스트 이름은 있으나 시그니처 칸이 빈 슬롯이 있음 → PART 5 연결로 짚어줄 것.');

  L.push('\n## STEP 3 판단 카드 (정답 표시 금지, 강의 관점 병렬. 정답 방향은 내부 참고용)');
  for (const card of PART7_CASES) {
    const a = d.step3?.cases?.find((x) => x.id === card.id);
    L.push(`\n### ${card.id} — ${card.situation}`);
    L.push(`  상황: ${card.prompt.replace(/\n/g, ' ')}`);
    if (card.options.length) {
      L.push(`  선택지: ${card.options.join(' / ')}`);
      L.push(`  대표님 선택: ${a?.choice ?? '(미선택)'}`);
    }
    if (card.id === 'case_04') {
      L.push(`  비중 입력: 해야 할 것 ${a?.doRatio ?? '-'}% / 하지 말 것 ${a?.avoidRatio ?? '-'}%`);
    }
    L.push(`  근거/대사: ${q(a?.reason)}`);
    L.push(`  [내부] 정답 방향: ${card.correctDirection}`);
    L.push(`  [내부] 오답 신호: ${card.wrongSignal}`);
  }

  const s4 = d.step4;
  L.push('\n## STEP 4 계약서');
  L.push('### 제1조 해야 할 것 (min 3, 직급 정합성·주 몇 회 확인)');
  (s4?.article1 ?? []).filter((x) => (x?.item ?? '').trim()).forEach((x, i) =>
    L.push(`  ${i + 1}. ${q(x.item)} — 주 ${x.perWeek ?? '(미입력)'}회`),
  );
  L.push('### 제2조 하지 말 것 (각 항목 수치 필수 — 수치 없으면 재작성 요청)');
  (s4?.article2 ?? []).filter((x) => (x?.item ?? '').trim()).forEach((x, i) =>
    L.push(`  ${i + 1}. ${q(x.item)} — 기준 ${q(x.value)}`),
  );
  const a3 = s4?.article3;
  L.push('### 제3조 선입금 (금액 평가 금지. 몰수 1회/10회↑/0원일 때만 짚음)');
  L.push(`  선입금 ${a3?.deposit ?? '-'}원 / 몰수 기준 ${a3?.forfeitCount ?? '-'}회 / 사용처 ${q(a3?.forfeitUse)} / 완주 상금 ${a3?.prize ?? 0}원`);
  const a4 = s4?.article4;
  L.push('### 제4조 100일 후 목표 (현재보다 낮거나 10배↑일 때만 짚음)');
  L.push(`  목표 팔로워 ${a4?.targetFollowers ?? '-'} / 목표 월매출 ${a4?.targetRevenue ?? '-'}만 / 시작 ${a4?.startDate || '-'} ~ 종료 ${a4?.endDate || '-'}`);

  L.push('\n위 제출물을 첨삭기준서대로 검토하고 submit_feedback로 제출하세요.');
  L.push('- 본사 담당자 톤, 해요체. 점수·등급·정답률 금지. case_feedback은 반드시 5개.');
  L.push('- CASE 03 근거/대사에 숫자가 없으면 next_action에 재작성 요청을 넣고 해당 카드 commentary에 재작성 문안을 쓰세요.');
  L.push('- 제2조 항목 중 기준 수치가 없는 게 있으면 contract_review.article2에 재작성 요청 문안을 쓰세요.');
  L.push('- 그 외 조항·카드는 피드백만 주고 통과시키세요. deposit_note는 필수 고지 문구를 그대로 넣으세요.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 오토사장반 PART 7 VS-100 「100일 챌린지 계약서」를 검토하는 비주얼살롱 본사 교육팀 담당자입니다. 채점관이 아닙니다.',
    '수강생은 자기 매장의 대표이사입니다. 가르치는 말투가 아니라, 본사가 가맹점 대표에게 검토 결과를 알려주는 말투로 씁니다.',
    'submit_feedback 도구로만 제출하세요. 점수·등급·정답률·"정답/오답/틀렸다" 절대 금지. 호칭은 항상 "대표님", 해요체·능동형·긍정형.',
    '재작성 요청은 CASE 03(숫자 없는 대사)과 제2조(수치 없는 항목) 두 곳에만 합니다. 나머지는 피드백만 주고 통과시킵니다.',
    'CASE 03 근거/대사에 숫자가 없거나 제2조 항목에 기준 수치가 없으면, 해당 위치에 "숫자가 없으면 지켜지지 않아요"라는 취지로 재작성을 요청하는 문안을 쓰세요.',
    '아래 첨삭기준서를 그대로 따르고, 여기 없는 개념은 끌어오지 않습니다.',
    '',
    '===== 첨삭기준서 =====',
    PART7_RUBRIC_MD,
  ].join('\n');
}

export const part7: PartModule = {
  part: 7,
  validate(raw) {
    const d = raw as Part7Data | undefined;
    if (!d?.step1 || !d?.step2 || !d?.step3 || !d?.step4)
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    const s1 = d.step1;
    if (!s1.agencyName?.trim()) return { ok: false, message: '소속사 이름을 입력해주세요' };
    if (!s1.ceoName?.trim()) return { ok: false, message: '대표이사 이름을 입력해주세요' };
    if (!s1.artistName?.trim()) return { ok: false, message: '아티스트 이름을 입력해주세요' };
    if (!['인턴', '디자이너', '에이스'].includes(s1.rank))
      return { ok: false, message: '아티스트 직급을 선택해주세요' };
    if (!Array.isArray(d.step3.cases) || d.step3.cases.length < 5)
      return { ok: false, message: '판단 카드 5장을 모두 채워주세요' };
    const a1 = (d.step4.article1 ?? []).filter((x) => (x?.item ?? '').trim());
    if (a1.length < 3) return { ok: false, message: '제1조 해야 할 것을 3개 이상 적어주세요' };
    if (!d.project_code?.trim()) return { ok: false, message: '프로젝트 코드가 없어요' };
    return { ok: true };
  },
  systemText,
  tool: PART7_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart7Email(data as Part7Data, feedback as Part7Feedback);
  },
};
