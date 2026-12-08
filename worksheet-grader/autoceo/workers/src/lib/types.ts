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
}

// ---- 제출 데이터 (프론트 localStorage 구조 그대로, PRD PART0 §9-4) ----
export interface Part0Artist {
  name: string;
  concepts: string[];
  service: string;
  targetRevenue: number; // 만원
}
export interface Part0Step1 {
  capital: number; // 가용 자본금 (만원)
  designerCount: number; // 목표 디자이너 수
  revenuePerDesigner: number; // 디자이너 1인 목표 월매출 (만원)
  profitMargin: number; // 목표 순이익률 (%)
  vision5y: string; // 5년 뒤 나는 뭘 하고 있을까요
  firstWish: string; // 그 돈으로 제일 먼저 하고 싶은 것
}
export interface Part0Step2 {
  agencyName: string;
  ceoName: string;
  slogan: string;
  artists: Part0Artist[];
  signed: boolean;
}
// 결재: choice 는 사람이 읽는 선택지 원문("단가를 올린다" 등)을 그대로 보냄
export interface Part0Decision {
  cardId: number; // 1~5
  choice: string;
  reason: string;
}
export interface Part0Step3 {
  decisions: Part0Decision[];
}
export interface Part0Step4 {
  statement: string; // "나는 [ ]을(를) 하는 사람이다" 의 [ ]
}
export interface Part0Data {
  step1: Part0Step1;
  step2: Part0Step2;
  step3: Part0Step3;
  step4: Part0Step4;
  updatedAt?: string;
}

// ---- AI 구조화 첨삭 (표·비포애프터 시각화용, 간결 필드) ----
export interface Part0DecisionFeedback {
  card_id: number; // 1~5
  key_line: string; // 한 줄 핵심 (≤22자, 스캔용)
  commentary: string; // 대표님의 판단 (2~3문장, 간결)
}
export interface Part0Feedback {
  casting_feedback: string[]; // 캐스팅 짚을 점 (해당만, 각 1문장)
  growth_note: string; // 김칫국 숫자 코멘트 (1~2문장)
  vision_feedback: string; // 5년 뒤 그림 (1문장, 없으면 빈 문자열)
  decision_feedback: Part0DecisionFeedback[]; // 결재 카드별 (5개)
  well_done: string[]; // ✅ 잘 잡은 것 (2~3개, 각 1문장)
  to_improve: string[]; // 🔍 한 번 더 볼 것 (1~3개, 각 1문장)
  statement_feedback: string; // 대표님의 한 마디 (1~2문장)
  closing: string; // 마무리 + PART 1 연결 (1~2문장)
}

// ---- 제출 레코드 (autoceo_submissions 표, 파트 공용) ----
export interface Submission {
  id: string;
  email: string;
  part_number: number;
  data: unknown; // 파트 모듈이 검증·캐스팅
  marketing_consent: boolean;
  status: 'pending' | 'scored' | 'error';
  feedback: unknown;
  email_html: string | null;
  error_msg: string | null;
  created_at: string;
  scored_at: string | null;
}

// ---- 파트 모듈 인터페이스 (parts/part{n}.ts 가 구현, registry에 등록) ----
export interface EmailOut {
  subject: string;
  html: string;
}
export interface PartModule {
  part: number; // 0~9
  // 제출 데이터 유효성. ok=false면 라우트가 message로 400 응답.
  validate(data: unknown): { ok: true } | { ok: false; message: string };
  systemText(): string; // rubric 전문 + 출력 규칙 (캐싱 블록)
  tool: Record<string, unknown>; // Anthropic tool 스키마 (name 포함)
  userContent(data: unknown): string; // 이번 제출 → 유저 메시지
  buildEmail(data: unknown, feedback: unknown): EmailOut;
}
