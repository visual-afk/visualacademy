// 환경변수 (wrangler secret / .dev.vars / [vars])
export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  ANTHROPIC_API_KEY: string;
  RESEND_API_KEY: string;
  FROM_EMAIL: string;
  ALLOWED_ORIGIN: string;
  CLAUDE_MODEL: string;
  SITE_WEBHOOK_URL?: string; // 비주얼아카데미 사이트 — 채점 끝 알림 (lib/site.ts)
  SITE_WEBHOOK_SECRET?: string;
  MAX_ATTEMPTS: string;
  CLUB_REQUIRED_LECTURES?: string; // 2000클럽 자격 강의 수 (기본 8)
  IMWEB_WEBHOOK_SECRET?: string; // 아임웹 결제 웹훅 인증 토큰 (URL ?token= 또는 헤더로 전달)
  MEMBERSHIP_MONTHS?: string; // 결제 시 부여할 수강 개월 수 (기본 12)
}

export interface Group {
  id: string;
  name: string;
  admin_email: string;
  seat_count: number;
  expires_at?: string | null; // 단체 수강 만료일 (멤버가 상속)
}

export interface User {
  id: string;
  email: string;
  name: string | null; // 비어 있으면 학생이 첫 사용 때 셀프 입력
  salon_name: string | null;
  type: 'individual' | 'team_member' | 'team_admin';
  group_id: string | null;
  purchased_at: string;
  expires_at: string;
}

// 문항 비교 카드 (A vs B 등을 직관적으로 보여줌)
export interface CompareStat {
  label: string; // 지표명 (예: 팔로워)
  value: string; // 값 (예: 1,800)
  hot?: boolean; // 핵심 대비 항목이면 강조색
}
export interface CompareCard {
  head: string; // 카드 제목 (예: 디자이너 A)
  stats: CompareStat[];
}

export interface Question {
  key: string; // "q1"
  q: string; // 문항 텍스트
  type?: 'text' | 'number';
  unit?: string; // 숫자 문항 단위 (예: 만원, %)
  benchmark_key?: string; // benchmarks.metric_key 와 연결
  placeholder?: string;
  key_point?: string; // 채점 방향
  min_len?: number; // 최소 글자수
  compare?: CompareCard[]; // 있으면 위젯이 A/B 비교 카드로 렌더
  steps?: string[]; // 있으면 단계 안내 리스트로 렌더 (예: 6단계)
  steps_title?: string; // 단계 리스트 제목 (예: 이천플랜 6단계)
}

export interface Worksheet {
  id: string;
  part: number;
  lecture: number;
  title: string | null;
  questions: Question[];
  system_prompt: string;
  lecture_script: string | null;
  max_score: number;
}

// ---- 참조 데이터 ----
export interface Benchmark {
  metric_key: string;
  label: string;
  ideal_value: number;
  unit: string | null;
  note: string | null;
}
export interface TypeDef {
  code: string;
  name: string;
  domain: string | null;
  criteria: string[];
  description: string | null;
}
export interface Persona {
  code: string;
  name: string;
  stats: Record<string, string>;
  story: string | null;
}
export interface Lecture {
  part: number;
  lecture: number;
  title: string;
  topic_tags: string[];
  summary: string | null;
}

// 채점에 쓰이는 참조 묶음 (캐싱 블록에 들어감)
export interface ReferenceData {
  benchmarks: Benchmark[];
  types: TypeDef[];
  personas: Persona[];
  lectures: Lecture[];
}

// ---- 채점 결과 (이메일 8섹션) ----
export interface RealityNumber {
  label: string;
  value: string; // 수강생 입력값 (단위 포함 표기)
  benchmark: string; // 이천 기준 표기
  comparison: string; // "기준의 27%" 등
  note: string; // 한 줄 해석
  good: boolean; // 기준 이상이면 true (색상용)
}
export interface TypeDiagnosis {
  code: string;
  name: string;
  domain: string;
  matched: number; // 체크리스트 중 몇 개 해당
  total: number;
  note: string;
}
export interface QuestionFeedback {
  key: string;
  answer_marked: string; // 학생 답변 + 교정 마크업 (아래 마커 규칙)
  correct_point: string; // 정답 핵심
  praise: string; // 칭찬
  fix: string; // 고칠 점
  actions: string[]; // "내일 당장 해보세요" 3단계
}
export interface SimilarPersona {
  code: string;
  name: string;
  comparison: string;
}
export interface RecommendedLecture {
  part: number;
  lecture: number;
  title: string;
  reason: string;
}
export interface WeeklyMission {
  title: string;
  items: string[];
  connection: string; // 다음 워크시트와의 연결 한 줄
}
export interface NextPreview {
  questions: string[];
}
export interface Feedback {
  total_score: number;
  summary: string;
  reality_numbers: RealityNumber[];
  type_diagnosis: TypeDiagnosis[];
  per_question: QuestionFeedback[];
  similar_persona: SimilarPersona | null;
  recommended_lectures: RecommendedLecture[];
  weekly_mission: WeeklyMission | null;
  next_worksheet_preview: NextPreview | null;
}

export interface Submission {
  id: string;
  user_id: string;
  part: number;
  lecture: number;
  attempt: number;
  answers: Record<string, string>;
  score: number | null;
  feedback: Feedback | null;
  email_html: string | null;
  status: 'pending' | 'scored' | 'error';
  submitted_at: string;
  scored_at: string | null;
}
