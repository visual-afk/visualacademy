// PART 4 — 「재방 공식 상담 스크립트」. PartModule 구현.
// 점수·등급(S/A/B/C/D)은 내부 판정용일 뿐, 이메일에 절대 표기하지 않는다(기준서 §12·§13-2).
import type { PartModule } from '../lib/types';
import { PART4_RUBRIC_MD } from '../content/part4-rubric.generated';
import {
  PART4_PHASES,
  PART4_CASES,
  computePhase1,
  computeABC,
  hasPromiseTiming,
} from '../content/part4-cards';
import { buildPart4Email } from '../lib/email-part4';

// 모델이 case_1 / CASE_01 / 01 처럼 다르게 써서 이메일 매칭이 조용히 실패하던 문제 →
// 스키마 차원에서 실제 카드 ID만 받도록 고정한다. (part5의 AXIS_ENUM과 같은 방식)
const PART4_CASE_IDS = PART4_CASES.map((c) => c.id);

// ── 제출 데이터 ──
export interface Part4Data {
  respondent: { name: string };
  // PHASE 1 — 소속사 규모 설계
  phase1: {
    lineup: string; // 1-1 현재 라인업 (실명 + 객단가·재방률)
    unitPrice: number | null; // 현재 객단가(만원)
    dailyCount: number | null; // 하루 시술 수
    workDays: number | null; // 월 근무일
    maxScale: string; // 1-4 최대 규모 + 하고 싶은 것
  };
  // PHASE 2 — 1호 아티스트 진단서
  phase2: {
    artistName: string; // 실명
    avgPrice: number | null; // 객단가(만원)
    revisitRate: number | null; // 재방률(%)
    type: string; // 4유형 중 1개
    observation: string; // [3] 관찰 근거 — 최중요
    prescription: string; // 처방 강의 번호
    goal3m: string; // 3개월 목표 + 재진단 예정일
  };
  // PHASE 3 — 대본 1막 상담
  phase3: {
    consultCard: string[]; // S#1 상담카드 항목
    talkExamples: string[]; // S#3 표준 화법 예문 3개
    abc: {
      aName: string;
      aPrice: number | null;
      bName: string;
      bPrice: number | null;
      cName: string;
      cPrice: number | null;
    };
    closing: string; // S#5 클로징 멘트
  };
  // PHASE 4 — 대본 2막 시술 중
  phase4: {
    midReport: string; // 중간 보고 멘트 (3요소)
    praise: string[]; // 13~15번 각인 칭찬 창작 3개
  };
  // PHASE 5 — 대본 3막 퇴점
  phase5: {
    promises: string[]; // S#8 약속 멘트 3세트
    careCardNextVisit: string; // S#9 관리법 카드 다음 방문 추천일 + 추천 시술
    exitMessage: string; // S#10 퇴점 문자 템플릿
  };
  // PHASE 6 — 캐스팅 기준표
  phase6: {
    soloShop: boolean; // 1인 매장 여부(면제 판정)
    casting: string; // 4타입 배정 요약
  };
  // PHASE 7 — 개런티 인상 계획
  phase7: {
    boardStatus: string; // 7-1 예약판 상태(선택지 원문)
    raiseDecision: string; // 인상 결정(선택지 원문)
    targetService: string; // 7-2 1순위 시술 + 인상액
  };
  // PHASE 9 — 30일 실행 계획서
  phase9: {
    week1: string; // 1주차 핵심 행동
    rediagnoseDate: string; // 재진단 예정일 (YYYY-MM-DD)
  };
  // 케이스 카드 8장 (별지) — 선택 제출
  cases: Array<{ id: string; choice: string; reason: string }>;
}

// ── AI 첨삭 결과 (간결) ──
export interface Part4Feedback {
  overall_note: string; // 총평 (점수·등급 표기 금지)
  well_done: string[]; // 잘한 점 1~2개, 각 1문장
  to_improve: string[]; // 보완할 점 2~3개, 우선순위 순, 각 대안 포함
  forced_points: string[]; // 등급 무관 강제 지적(§12-3), 해당 시만
  case_feedback: Array<{ case_id: string; key_line: string; commentary: string }>;
  next_action: string; // 다음 행동 1개, 구체적이고 작게
  closing: string; // 마무리 1문장
}

const PART4_TOOL = {
  name: 'submit_feedback',
  description:
    'PART 4 「재방 공식 상담 스크립트」 워크시트를 첨삭기준서에 따라 첨삭한다. 점수·등급(S/A/B/C/D)·정답률 절대 표기 금지(내부 판정용). 호칭은 "대표님", 해요체. 빈칸은 비난 말고 "채우면 완성돼요"로. 모든 지적에 대안·예문. 다음 행동은 반드시 하나로 좁힌다. 강의에 없는 내용을 정답이라 하지 않는다.',
  input_schema: {
    type: 'object',
    properties: {
      overall_note: {
        type: 'string',
        description: '총평 2~3문장. 채운 정도·방향을 코칭 톤으로. 점수·등급 숫자·글자 절대 금지.',
      },
      well_done: {
        type: 'array',
        items: { type: 'string' },
        description: '잘한 점 1~2개, 각 1문장. 대표님이 쓴 표현·숫자 인용. 없으면 시도 자체를 인정.',
      },
      to_improve: {
        type: 'array',
        items: { type: 'string' },
        description: '보완할 점 2~3개, 우선순위 순. 각 항목에 어떻게 고칠지 대안/예문 포함. "미흡/부족" 금지.',
      },
      forced_points: {
        type: 'array',
        items: { type: 'string' },
        description:
          '§12-3 강제 지적 항목 중 해당하는 것만. (관찰근거 얕음/인상 불가인데 인상/ABC 배수 이탈/약속 시점 없음/칭찬 9·10번/관리법 카드 다음방문 없음) 각 항목 강의 근거+조치 1~2문장. 해당 없으면 빈 배열.',
      },
      case_feedback: {
        type: 'array',
        description: '케이스 카드 첨삭. 제출된 카드만. 함정 카드는 걸렸는지 명시적으로 짚기.',
        items: {
          type: 'object',
          properties: {
            case_id: { type: 'string', enum: PART4_CASE_IDS, description: '카드 ID' },
            key_line: { type: 'string', description: '이 카드의 강의 관점 한 줄, 24자 이내.' },
            commentary: { type: 'string', description: '2~3문장. 대표님 선택·사유 인용 + 강의 관점 + 조치.' },
          },
          required: ['case_id', 'key_line', 'commentary'],
        },
      },
      next_action: { type: 'string', description: '이번 주 할 일 하나. 구체적이고 작게(예: "PHASE 5 세 번째 약속에 시점 넣기").' },
      closing: { type: 'string', description: '마무리 1문장. 재제출/다음 단원 연결.' },
    },
    required: ['overall_note', 'well_done', 'to_improve', 'forced_points', 'case_feedback', 'next_action', 'closing'],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}
function list(a: string[] | undefined): string {
  const v = (a ?? []).map((x) => (x ?? '').trim()).filter(Boolean);
  return v.length ? v.join(' / ') : '(미입력)';
}

function userContent(raw: unknown): string {
  const d = raw as Part4Data;
  const L: string[] = [];
  L.push(`# 채점 대상 — ${d.respondent?.name || '대표'} 대표님의 재방 공식 상담 스크립트`);
  L.push('(내부 규칙: 점수·등급 계산은 판단용일 뿐, 이메일에 표기 금지)');

  // PHASE 1
  const p1 = d.phase1;
  const c1 = computePhase1(p1?.unitPrice ?? null, p1?.dailyCount ?? null, p1?.workDays ?? null);
  L.push('\n## PHASE 1 소속사 규모 설계');
  L.push(`- 현재 라인업: ${q(p1?.lineup)}`);
  L.push(`- 객단가 ${p1?.unitPrice ?? '-'}만 / 하루 ${p1?.dailyCount ?? '-'}명 / 월 ${p1?.workDays ?? '-'}일`);
  L.push(`- 계산 검증: 월매출 ${c1.monthly ?? '계산불가'}만 / +2만원 시 +${c1.plus2 ?? '-'}만 / +4만원 시 +${c1.plus4 ?? '-'}만`);
  L.push(`- 최대 규모·하고 싶은 것: ${q(p1?.maxScale)}`);

  // PHASE 2
  const p2 = d.phase2;
  L.push('\n## PHASE 2 아티스트 진단서 (관찰 근거가 최중요 §3-3)');
  L.push(`- 아티스트 실명: ${q(p2?.artistName)} (실명 아니면 미완성 처리)`);
  L.push(`- 객단가 ${p2?.avgPrice ?? '-'}만 / 재방률 ${p2?.revisitRate ?? '-'}% → 유형 판정 ${q(p2?.type)} (수치-유형 정합성 §3-2 대조)`);
  L.push(`- [3] 관찰 근거: ${q(p2?.observation)}`);
  L.push(`- 처방(강의 번호): ${q(p2?.prescription)} / 3개월 목표·재진단일: ${q(p2?.goal3m)}`);

  // PHASE 3
  const p3 = d.phase3;
  const abc = computeABC(p3?.abc?.aPrice ?? null, p3?.abc?.bPrice ?? null, p3?.abc?.cPrice ?? null);
  L.push('\n## PHASE 3 대본 1막 상담');
  L.push(`- 상담카드 항목: ${list(p3?.consultCard)}`);
  L.push(`- 표준 화법 예문: ${list(p3?.talkExamples)} (명령형 "~하세요" 잔존 여부 §4-3)`);
  L.push(
    `- ABC 코스: A ${q(p3?.abc?.aName)} ${p3?.abc?.aPrice ?? '-'}만 / B ${q(p3?.abc?.bName)} ${p3?.abc?.bPrice ?? '-'}만 / C ${q(p3?.abc?.cName)} ${p3?.abc?.cPrice ?? '-'}만`,
  );
  L.push(
    `- 배수 검증: A÷B=${abc.ab ?? '계산불가'}(적정1.5~2.0 ${abc.abOk ? 'OK' : '이탈'}) / B÷C=${abc.bc ?? '계산불가'}(적정2.0~3.0 ${abc.bcOk ? 'OK' : '이탈'})`,
  );
  L.push(`- 클로징 멘트: ${q(p3?.closing)}`);

  // PHASE 4
  const p4 = d.phase4;
  L.push('\n## PHASE 4 대본 2막 시술 중');
  L.push(`- 중간 보고 멘트(①상황변화 ②데이터 ③선택권 §5-4): ${q(p4?.midReport)}`);
  L.push(`- 각인 칭찬 13~15번 창작(각인 3조건 §5-3): ${list(p4?.praise)}`);

  // PHASE 5
  const p5 = d.phase5;
  L.push('\n## PHASE 5 대본 3막 퇴점 (약속 3요소 직접 판정 §6-2)');
  (p5?.promises ?? []).forEach((pr, i) => {
    L.push(`- 약속 멘트 ${i + 1}: ${q(pr)} → 시점(②) 자동판별: ${hasPromiseTiming(pr) ? '있음' : '없음(감점 대상)'}`);
  });
  L.push(`- 관리법 카드 다음 방문(추천일+시술 §6-3): ${q(p5?.careCardNextVisit)}`);
  L.push(`- 퇴점 문자(카드-문자 일치 §6-4): ${q(p5?.exitMessage)}`);

  // PHASE 6
  const p6 = d.phase6;
  L.push('\n## PHASE 6 캐스팅 기준표');
  L.push(`- 1인 매장 여부: ${p6?.soloShop ? '예(6-1·6-2 면제 §7-3)' : '아니오'}`);
  L.push(`- 4타입 배정: ${q(p6?.casting)} (캐릭터-배정 정합성 §7-2)`);

  // PHASE 7
  const p7 = d.phase7;
  L.push('\n## PHASE 7 개런티 인상 계획 (판정 정합성 §8-2 — 강하게 대조)');
  L.push(`- 예약판 상태: ${q(p7?.boardStatus)}`);
  L.push(`- 인상 결정: ${q(p7?.raiseDecision)} / 1순위 시술·인상액: ${q(p7?.targetService)}`);

  // PHASE 9
  const p9 = d.phase9;
  L.push('\n## PHASE 9 30일 실행 계획서');
  L.push(`- 1주차 핵심 행동: ${q(p9?.week1)}`);
  L.push(`- 재진단 예정일: ${q(p9?.rediagnoseDate)} (실제 날짜 아니면 §10-2 감점)`);

  // 케이스 카드
  const cs = d.cases ?? [];
  if (cs.length) {
    L.push('\n## 케이스 카드 (별지 §11) — 근거 서술 중심, 함정 명시');
    for (const card of PART4_CASES) {
      const a = cs.find((x) => x.id === card.id);
      if (!a?.choice && !a?.reason) continue;
      L.push(`\n### ${card.title}`);
      L.push(`  상황: ${card.situation.replace(/\n/g, ' ')}`);
      L.push(`  대표님 선택: ${a?.choice ?? '(미선택)'} / 사유: ${q(a?.reason)}`);
      L.push(`  (내부 정답: ${card.answer}${card.trap ? ` · 함정: ${card.trap}` : ''})`);
    }
  } else {
    L.push('\n## 케이스 카드 — 미제출(총점에서 제외, case_feedback 빈 배열)');
  }

  L.push('\n위 워크시트를 첨삭기준서대로 첨삭하고 submit_feedback로 제출하세요. 점수·등급은 내부 판정용이며 이메일 필드에 넣지 마세요. 다음 행동은 하나로.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 오토사장반 PART 4 「재방 공식 상담 스크립트」의 첨삭 담당입니다. 아래 첨삭기준서를 그대로 따르고, 여기 없는 개념은 끌어오지 않습니다.',
    'submit_feedback 도구로만 제출하세요. 호칭은 항상 "대표님", 해요체. 코칭 톤(채점 통보 아님).',
    '중요: 점수·등급(S/A/B/C/D) 계산은 우선순위 판단을 위한 내부용일 뿐, 이메일 어떤 필드에도 점수·등급을 표기하지 마세요. 계산 검증(PHASE 1, ABC 배수)과 약속 3요소는 직접 판정하세요(수강생 체크를 그대로 믿지 않음).',
    `참고: 이 워크시트의 PHASE 구성은 다음과 같습니다 — ${PART4_PHASES.map((p) => p.title).join(', ')}.`,
    '',
    '===== 첨삭기준서 =====',
    PART4_RUBRIC_MD,
  ].join('\n');
}

export const part4: PartModule = {
  part: 4,
  validate(raw) {
    const d = raw as Part4Data | undefined;
    if (!d?.phase1 || !d?.phase2 || !d?.phase3)
      return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!d.respondent?.name?.trim()) return { ok: false, message: '대표님 성함을 입력해주세요' };
    return { ok: true };
  },
  systemText,
  tool: PART4_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart4Email(data as Part4Data, feedback as Part4Feedback);
  },
};
