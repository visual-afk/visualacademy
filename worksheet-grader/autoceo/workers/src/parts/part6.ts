// PART 6 — 아티스트 데뷔 기획서. PartModule 구현.
// 채점·등급·점수 이메일 노출 없음(첨삭기준서 §0·1.2). 강의 용어 그대로, 해요체, 깎지 않기.
import type { PartModule } from '../lib/types';
import { PART6_RUBRIC_MD } from '../content/part6-rubric.generated';
import { PART6_CARDS, computePart6Numbers } from '../content/part6-cards';
import { buildPart6Email } from '../lib/email-part6';

// 모델이 case_1 / CASE_01 / 01 처럼 다르게 써서 이메일 매칭이 조용히 실패하던 문제 →
// 스키마 차원에서 실제 카드 ID만 받도록 고정한다. (part5의 AXIS_ENUM과 같은 방식)
const PART6_CASE_IDS = PART6_CARDS.map((c) => c.id);

// ── 제출 데이터 (프론트 localStorage 구조 그대로) ──
export interface Part6Case {
  id: string; // 'case_01'..'case_04'
  choice: string; // 라디오 선택값 (CASE04는 '')
  checks: string[]; // CASE01 어긋난 요소 복수선택 (그 외는 [])
  reason: string; // 근거 서술
}
export interface Part6ReverseRow {
  now: string;
  after: string;
}
export interface Part6Data {
  step1: {
    designerName: string; // 지명할 디자이너 이름
    currentAlias: string; // 지금 쓰는 활동명 (없으면 "없음")
    career: number | null; // 경력(년)
    pickReason: string; // 1호로 정한 이유 (≤40자)
    ceoName: string; // 소속사 대표 이름 (타이핑 서명)
  };
  step2: { cases: Part6Case[] }; // 4개
  step3: {
    topService1: string; // 매출 1위 시술
    topShare1: number | null; // 1위 비중(%)
    topService2: string; // 매출 2위 시술
    topShare2: number | null; // 2위 비중(%)
    signature: string; // 확정 시그니처
    targetAge: string; // 연령대 (select)
    targetJob: string; // 직업군
    targetWants: string[]; // 원하는 것 3개
    idealTone: string; // 이상적 디자이너 말투
    idealOutfit: string; // 옷차림
    idealMood: string; // 분위기
    idealNameFeel: string; // 이름 느낌
    reverse: {
      alias: Part6ReverseRow; // 활동명
      photo: Part6ReverseRow; // 프로필 사진
      outfit: Part6ReverseRow; // 매장 출근복
      feed: Part6ReverseRow; // 인스타 피드
      tone: Part6ReverseRow; // 매장 응대 톤
    };
    caption: string; // 캡션 샘플 (≤100자)
  };
  step4: {
    customers: number | null; // 월 시술 고객 수
    price: number | null; // 객단가(원)
    currentRevisit: number | null; // 현재 재방률(%)
    targetRevisit: number | null; // 목표 재방률(%)
    totalDesigners: number | null; // 우리 매장 디자이너 총 인원
    visionText: string; // "이 돈이면 뭘 할 수 있어요?" (≤40자)
  };
  updatedAt?: string;
}

// ── AI 첨삭 결과 (간결 구조화) ──
export interface Part6Feedback {
  opening_note: string; // 인사 + 첫 문단 (등급명·점수 없이, 1~2문장)
  profile_card: {
    headline: string; // 카드 헤드라인 (활동명 등, 1줄)
    lines: string[]; // "라벨|값" 형식 7줄 (§7.3 항목). '|' 없으면 값만.
  };
  case_feedback: Array<{
    case_id: string; // case_01..case_04
    key_line: string; // 강의 관점 한 줄 (≤24자)
    commentary: string; // 3~5문장 코칭
  }>;
  checklist: string[]; // 데뷔 실행 체크리스트 (동적, 각 "항목 — 시점")
  closing: string; // 맺음말 (1~2문장, PART 7 연결)
}

const PART6_TOOL = {
  name: 'submit_feedback',
  description:
    'PART 6 아티스트 데뷔 기획서를 첨삭기준서대로 첨삭한다. 점수·등급명·정답/오답 이메일 노출 금지. 평가하되 깎아내리지 않는다. 강의 용어(시그니처 역산, 매칭 4요소, 디테일 누적, 어플 안 돼요, 핏, 카멜레온형) 그대로. 호칭은 "대표님", 전 문장 해요체. 빈약한 입력도 프로필 카드는 완성형으로 낸다.',
  input_schema: {
    type: 'object',
    properties: {
      opening_note: {
        type: 'string',
        description: '인사 + 첫 문단 1~2문장. 등급명·점수 절대 노출 금지. 디자이너명을 넣어 시작.',
      },
      profile_card: {
        type: 'object',
        description: '§7 아티스트 프로필 카드. STEP3 입력을 다듬어 완성형 문장으로. 지어내지 말 것.',
        properties: {
          headline: { type: 'string', description: '카드 상단 한 줄(보통 활동명 "바꾼 뒤").' },
          lines: {
            type: 'array',
            description:
              '7줄. 각 줄 "라벨|값" 형식. 라벨 순서: 시그니처|타겟|스타일 톤|촬영 가이드|피드 방향|응대 톤. 각 값 §7.2 글자 수 준수.',
            items: { type: 'string' },
          },
        },
        required: ['headline', 'lines'],
      },
      case_feedback: {
        type: 'array',
        description: '진단 카드 4개(case_01~case_04) 피드백. 반드시 4개. 채점 아니라 코칭.',
        items: {
          type: 'object',
          properties: {
            case_id: { type: 'string', enum: PART6_CASE_IDS, description: '카드 ID' },
            key_line: { type: 'string', description: '강의 관점 한 줄, 24자 이내.' },
            commentary: { type: 'string', description: '3~5문장. 판단 존중 + 강의 개념 연결 + 그래서 뭘 하면 되는지.' },
          },
          required: ['case_id', 'key_line', 'commentary'],
        },
      },
      checklist: {
        type: 'array',
        description: '§8.4 데뷔 실행 체크리스트. 입력에 따라 동적. 각 "항목 — 시점". "재방률 재측정 — 3개월 뒤"는 항상 포함.',
        items: { type: 'string' },
      },
      closing: { type: 'string', description: '맺음말 1~2문장 + PART 7 예고. 해요체.' },
    },
    required: ['opening_note', 'profile_card', 'case_feedback', 'checklist', 'closing'],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}

function userContent(raw: unknown): string {
  const d = raw as Part6Data;
  const s1 = d.step1;
  const s3 = d.step3;
  const s4 = d.step4;
  const n = computePart6Numbers(s4);
  const L: string[] = [];

  L.push(`# 채점 대상 — ${s1?.ceoName || '대표'} 대표님이 지명한 아티스트 데뷔 기획서`);

  L.push('\n## STEP1 아티스트 지명서');
  L.push(`- 지명 디자이너 ${q(s1?.designerName)} / 지금 활동명 ${q(s1?.currentAlias)} / 경력 ${s1?.career ?? '-'}년`);
  L.push(`- 1호로 정한 이유 ${q(s1?.pickReason)} / 대표 서명 ${q(s1?.ceoName)}`);

  L.push('\n## STEP2 매칭 진단 카드 (정답은 (내부)로만 참고, 이메일에 정답/오답 표시 금지)');
  for (const card of PART6_CARDS) {
    const a = d.step2?.cases?.find((x) => x.id === card.id);
    L.push(`\n### ${card.id} — ${card.situation}`);
    L.push(`  상황: ${card.prompt.replace(/\n/g, ' ')}`);
    if (card.options.length) {
      L.push(`  [${card.radioLabel}] 대표님 선택: ${a?.choice ?? '(미선택)'}  (내부 정답: ${card.answer})`);
    } else {
      L.push(`  (정오 판정 없음 — 방향성만 봄)`);
    }
    if (card.checks?.length) {
      L.push(`  [${card.checkLabel}] 대표님 선택: ${(a?.checks ?? []).join('·') || '(없음)'}  (내부 핵심: ${(card.answerChecks ?? []).join('·')})`);
    }
    L.push(`  [${card.reasonLabel}] ${q(a?.reason)}`);
    L.push(`  (내부 채점 방향) ${card.answerNote}`);
  }

  L.push('\n## STEP3 데뷔 기획서');
  L.push(`- 매출 1위 ${q(s3?.topService1)} (${s3?.topShare1 ?? '-'}%) / 2위 ${q(s3?.topService2)} (${s3?.topShare2 ?? '-'}%) / 확정 시그니처 ${q(s3?.signature)}`);
  L.push(`- 타겟: ${q(s3?.targetAge)} / 직업 ${q(s3?.targetJob)} / 원하는 것 ${(s3?.targetWants ?? []).filter(Boolean).join(', ') || '-'}`);
  L.push(`- 이상적 디자이너: 말투 ${q(s3?.idealTone)} / 옷차림 ${q(s3?.idealOutfit)} / 분위기 ${q(s3?.idealMood)} / 이름 느낌 ${q(s3?.idealNameFeel)}`);
  const rv = s3?.reverse;
  L.push('- 역산 설계 (지금 → 바꾼 뒤):');
  L.push(`  · 활동명 ${q(rv?.alias?.now)} → ${q(rv?.alias?.after)}`);
  L.push(`  · 프로필 사진 ${q(rv?.photo?.now)} → ${q(rv?.photo?.after)}`);
  L.push(`  · 매장 출근복 ${q(rv?.outfit?.now)} → ${q(rv?.outfit?.after)}`);
  L.push(`  · 인스타 피드 ${q(rv?.feed?.now)} → ${q(rv?.feed?.after)}`);
  L.push(`  · 매장 응대 톤 ${q(rv?.tone?.now)} → ${q(rv?.tone?.after)}`);
  L.push(`- 캡션 샘플 ${q(s3?.caption)}`);

  L.push('\n## STEP4 데뷔 수익 시뮬 (내부 계산 검증값, 원 단위)');
  L.push(`- 입력: 고객 ${s4?.customers ?? '-'}명 / 객단가 ${s4?.price ?? '-'}원 / 현재 재방 ${s4?.currentRevisit ?? '-'}% / 목표 재방 ${s4?.targetRevisit ?? '-'}% / 총 인원 ${s4?.totalDesigners ?? '-'}명`);
  L.push(`- 계산: 지금 월매출 ${n.nowMonthly.toLocaleString()}원 / 매칭 후 ${n.matchedMonthly.toLocaleString()}원 / 월 차이 ${n.monthlyDiff.toLocaleString()}원 / 1년 ${n.yearlyDiff.toLocaleString()}원 / 전체 적용 ${n.allApplied.toLocaleString()}원`);
  if (n.targetAdjusted) L.push(`  · 목표 재방률이 현재보다 낮아 현재+25%p(${n.usedTargetRevisit}%)로 보정함. 이 점 안내.`);
  L.push(`- "이 돈이면 뭘 할 수 있어요?" ${q(s4?.visionText)}`);

  L.push('\n위 기획서를 첨삭기준서대로 첨삭하고 submit_feedback로 제출하세요. case_feedback은 반드시 4개(case_01~case_04). 프로필 카드 7개 항목을 모두 채우고, 점수·등급명은 노출하지 마세요.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 비주얼살롱 오토사장반의 첨삭 담당자예요. 수강생은 미용실 원장이고, 이 워크시트에서는 "소속사 대표" 역할이에요. 대표를 대하는 톤으로 쓰고, 학생 대하듯 하지 마세요.',
    '모든 문장은 해요체로 씁니다. "틀렸어요", "부족해요", "오답" 같은 표현은 쓰지 않아요. 대신 "여기 하나만 더 보태면요", "한 번 더 볼까요"로 씁니다. 입력을 평가하되 깎아내리지 않아요.',
    '강의에서 쓴 용어를 그대로 쓰세요: 시그니처 역산, 매칭 4요소, 디테일 누적, 허위매물, 핏, 카멜레온형, 어플 안 돼요.',
    '강의에 없는 내용을 지어내지 마세요. 판정 근거는 첨부된 기준서 §2 범위 안에서만 씁니다. 점수 숫자·등급명은 이메일에 노출하지 않아요.',
    'submit_feedback 도구로만 제출하세요.',
    '',
    '===== 첨삭기준서 =====',
    PART6_RUBRIC_MD,
  ].join('\n');
}

export const part6: PartModule = {
  part: 6,
  validate(raw) {
    const d = raw as Part6Data | undefined;
    if (!d?.step1 || !d?.step2 || !d?.step3 || !d?.step4)
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!d.step1.designerName?.trim()) return { ok: false, message: '지명할 디자이너 이름을 입력해주세요' };
    if (!d.step1.ceoName?.trim()) return { ok: false, message: '대표님 성함으로 서명해주세요' };
    return { ok: true };
  },
  systemText,
  tool: PART6_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart6Email(data as Part6Data, feedback as Part6Feedback);
  },
};
