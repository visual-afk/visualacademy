// PART 5 — 시그니처 진단 (오각형). AI-리포트 파일럿. PartModule 구현.
// 화면은 훈련장 정답·오각형 총점을 즉시 보여주고, 이메일은 "그래서 뭘 할지"를 AI가 더해줘요.
import type { PartModule } from '../lib/types';
import { PART5_RUBRIC_MD } from '../content/part5-rubric.generated';
import {
  PART5_AXES,
  PART5_AXIS_LABELS,
  PART5_TRAINING_TOTAL,
  trainingLabel,
  gradeForTotal,
  lowestTwoAxisKeys,
  computePart5Numbers,
  type Part5AxisKey,
} from '../content/part5-cards';
import { buildPart5Email } from '../lib/email-part5';

// ── 제출 데이터 (프론트 localStorage 구조 그대로) ──
export interface Part5AxisInput {
  text: string; // ≤30자
  score: number; // 1~5
}
export interface Part5Data {
  artist: {
    name: string; // 활동명 (필수)
    years: number | null;
    revenue: number | null; // 월매출 (만원)
    revisitRate: number | null; // 재방률 (%)
  };
  training: {
    answers: Array<{ id: string; correct: boolean; chosen: string }>;
    correct: number; // 맞힌 개수
    total: number; // 7
  };
  pentagon: Record<Part5AxisKey, Part5AxisInput>;
  simulation: {
    designerCount: number | null;
    currentRevenue: number | null; // 만원
    alignedRevenue: number | null; // 만원
  };
}

// ── AI 첨삭 결과 (§14 출력 규격 · 짧은 필드) ──
export interface Part5Feedback {
  summary: string; // 지금 상태 (3~4문장, 총점/등급/한 줄 총평, 입력 인용)
  per_axis: Array<{ axis: string; comment: string }>; // 5개, axis=항목명, 각 2~3문장
  misaligned: string; // 어긋난 지점 (4~5문장, 미스매치 패턴 특정)
  renewal_plan: Array<{ title: string; body: string }>; // 낮은 2개만 (≤2)
  interview_script: string; // 면담 스크립트 (큰따옴표 필수)
  revenue_note: string; // 숫자로 보면 (시뮬 입력 시)
  weekly3: string[]; // 이번 주 3가지 (정확히 3개)
}

const AXIS_ENUM = PART5_AXES.map((a) => a.label);

const PART5_TOOL = {
  name: 'submit_report',
  description:
    'PART 5 시그니처 진단(오각형)을 첨삭기준서에 따라 리포트로 작성한다. 반드시 이 도구로만 제출한다. ' +
    '해요체·긍정형만, 명령형("~하십시오")·금지표현(망했어요/시급/부족/하위권 등)·금지용어(퍼스널 브랜딩/터치포인트/포지셔닝 등) 절대 금지. ' +
    '호칭은 "대표님". 수강생이 쓴 오각형 텍스트를 최소 3회 인용. 강의 개념(오각형 5항목·미스매치 3대 패턴·같은 시술 OK 같은 결 NO·이름 4단계)만 사용. 간결하게.',
  input_schema: {
    type: 'object',
    properties: {
      summary: { type: 'string', description: '지금 상태. 3~4문장. 총점과 등급을 자연스럽게 녹이고, 낮은 두 항목을 짚되 나머지는 건드리지 말라고 말해요.' },
      per_axis: {
        type: 'array',
        description: '오각형 5항목을 하나씩. 반드시 5개, 인스타·매장·디자이너·시그니처·고객핏 순서.',
        items: {
          type: 'object',
          properties: {
            axis: { type: 'string', enum: AXIS_ENUM, description: '항목명' },
            comment: { type: 'string', description: '2~3문장. 수강생이 쓴 그 항목 텍스트를 인용해서 현재 상태를 해석. 무효/빈 입력이면 점수만으로 짧게.' },
          },
          required: ['axis', 'comment'],
        },
      },
      misaligned: { type: 'string', description: '어긋난 지점. 4~5문장. 최저 2항목 조합으로 미스매치 패턴(텐션/옷차림/시술)을 특정하고, 어느 쪽을 바꾸는지(사람은 안 바꿔요) 말해요. 재방률이 있으면 신호로 인용.' },
      renewal_plan: {
        type: 'array',
        description: '이번에 손볼 두 가지. 낮은 2개 항목만. 최대 2개. 각 처방은 [왜(개념 인용)+뭘(구체 행동)+확인]을 담아요. "브랜딩 재정립" 같은 큰 건 금지, 이번 주 크기로.',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: '처방 한 줄 제목 (예: 인스타 프로필 사진).' },
            body: { type: 'string', description: '3~4문장. 왜 바꾸는지·구체적으로 뭘·뭘 보면 됐는지.' },
          },
          required: ['title', 'body'],
        },
      },
      interview_script: { type: 'string', description: '디자이너에게 할 말 초안. 5~6문장. 반드시 큰따옴표로 실제 입 밖에 낼 문장. 강점→관찰(숫자)→제안→마지막에 의견 묻기 순서.' },
      revenue_note: { type: 'string', description: '숫자로 보면. 3~4문장. 증분·순이익을 해석하되 2호점을 재촉하지 않아요. 시뮬 입력이 없으면 빈 문자열.' },
      weekly3: { type: 'array', items: { type: 'string' }, description: '이번 주에 할 세 가지. 정확히 3개. 각 30분 안에 끝나는 크기, 첫 번째가 가장 쉬운 것, 사람 만나는 건 마지막.' },
    },
    required: ['summary', 'per_axis', 'misaligned', 'renewal_plan', 'interview_script', 'revenue_note', 'weekly3'],
  },
} as const;

function q(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t ? `"${t}"` : '(미입력)';
}
function scores(d: Part5Data): Record<Part5AxisKey, number> {
  const out = {} as Record<Part5AxisKey, number>;
  for (const k of PART5_AXIS_LABELS) out[k] = Number(d.pentagon?.[k]?.score) || 0;
  return out;
}

function userContent(raw: unknown): string {
  const d = raw as Part5Data;
  const L: string[] = [];
  const sc = scores(d);
  const total = PART5_AXIS_LABELS.reduce((s, k) => s + sc[k], 0);
  const grade = gradeForTotal(total);
  const low = lowestTwoAxisKeys(sc);
  const n = computePart5Numbers(d.simulation || { designerCount: null, currentRevenue: null, alignedRevenue: null });

  const a = d.artist || ({} as Part5Data['artist']);
  L.push(`# 진단 대상 아티스트 — ${a.name || '(활동명 미입력)'}`);
  L.push(`- 연차 ${a.years ?? '-'}년차 / 월매출 ${a.revenue ?? '-'}만원 / 재방률 ${a.revisitRate ?? '-'}%`);

  L.push('\n## 오각형 5항목 (점수 1~5 · 텍스트는 대표님이 직접 쓴 말 → 반드시 인용)');
  for (const ax of PART5_AXES) {
    const v = d.pentagon?.[ax.key];
    const isLow = low.includes(ax.key);
    L.push(`- [${ax.label}] ${v?.score ?? '-'}점 — ${q(v?.text)}${isLow ? '  ← 최저 항목' : ''}`);
  }
  L.push(`\n- 총점 ${total}/25점 · 등급 "${grade}"`);
  L.push(`- 최저 2항목: ${low.map((k) => PART5_AXES.find((x) => x.key === k)?.label).join(' + ')} → 이 조합의 미스패치 패턴을 특정해서 처방해요 (§10 조합표)`);

  L.push('\n## 수익 시뮬레이션');
  if (n.hasInput) {
    L.push(`- 디자이너 ${d.simulation?.designerCount ?? '-'}명 / 현재 ${d.simulation?.currentRevenue ?? '-'}만 → 정렬후 ${d.simulation?.alignedRevenue ?? '-'}만`);
    L.push(`- 증분 월 ${n.deltaMonth}만 / 연 ${n.deltaYear}만 / 정렬후 순이익 월 ${n.profitMonth}만 / 2,000까지 ${n.shortfall}만 부족 / 2호점 ${n.canSecondStore ? '가능 구간' : '아직'}${n.overreach ? ' / (정렬후가 현재의 2배 초과 — §13-3 재방률부터)' : ''}`);
  } else {
    L.push('- 건너뜀 → revenue_note는 빈 문자열로 두거나 다음에 채워보라는 한 줄만.');
  }

  L.push('\n## 훈련장 결과 (참고용 · 리포트 본문에서 억지로 다루지 않아도 돼요)');
  L.push(`- ${d.training?.correct ?? 0}/${d.training?.total ?? PART5_TRAINING_TOTAL} 정답`);
  const wrong = (d.training?.answers ?? []).filter((x) => !x.correct);
  if (wrong.length) L.push(`- 갈린 지점: ${wrong.map((x) => `${trainingLabel(x.id)}(고른 답: ${x.chosen || '-'})`).join(', ')}`);

  L.push('\n위 진단을 첨삭기준서대로 리포트로 쓰고 submit_report로 제출하세요. per_axis는 5개, renewal_plan은 최저 2항목만, weekly3는 3개. 오각형 텍스트를 3회 이상 인용하세요.');
  return L.join('\n');
}

function systemText(): string {
  return [
    '당신은 비주얼살롱 오토사장반 PART 5 「시그니처 진단(오각형)」의 리포트 담당입니다. 아래 첨삭기준서를 처음부터 끝까지 따르고, 여기 없는 개념·용어는 절대 쓰지 않습니다.',
    'submit_report 도구로만 제출하세요. 점수를 다시 알려주는 문서가 아니라 "그래서 뭘 어떻게 할지"를 주는 진단서입니다.',
    '해요체·긍정형만, "~습니다/~하십시오/~바랍니다" 금지, 금지표현(§2-4)·금지용어(§3-9) 금지. 호칭은 "대표님". 대표님이 쓴 오각형 텍스트를 최소 3회 인용. 처방은 낮은 2개만, weekly3는 정확히 3개, 면담 스크립트는 큰따옴표로.',
    '',
    '===== 첨삭기준서 =====',
    PART5_RUBRIC_MD,
  ].join('\n');
}

export const part5: PartModule = {
  part: 5,
  validate(raw) {
    const d = raw as Part5Data | undefined;
    if (!d?.pentagon || !d?.artist) return { ok: false, message: '제출 데이터가 올바르지 않아요' };
    if (!d.artist.name?.trim()) return { ok: false, message: '아티스트 활동명을 입력해주세요' };
    for (const k of PART5_AXIS_LABELS) {
      const s = Number(d.pentagon?.[k]?.score);
      if (!Number.isFinite(s) || s < 1 || s > 5) return { ok: false, message: '오각형 5항목 점수를 모두 매겨주세요' };
    }
    return { ok: true };
  },
  systemText,
  tool: PART5_TOOL,
  userContent,
  buildEmail(data, feedback) {
    return buildPart5Email(data as Part5Data, feedback as Part5Feedback);
  },
};
