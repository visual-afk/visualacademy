/*
 * 성장 로드맵 그래프 좌표 — 실제 페이지(GrowthRoadmap)와 디자인 모드 미리보기(pv/main·pv/classes)가 함께 쓴다.
 * 12.02 시안: 단계 글씨는 모두 위쪽, 선은 왼쪽 아래(87.5%) → 오른쪽 위(39%)로 완만하게 오르는 직선.
 * 글씨가 위에 모이므로 선을 그래프 아래쪽 절반에 두어 글씨·사진과 겹치지 않게 했다.
 */
export const ROADMAP_LINE_START = 87.5;
export const ROADMAP_LINE_END = 39;

/** 각 단계 점의 높이(%) — 선 위 25% 간격 */
export const roadmapDotY = (i: number) =>
  Math.round((ROADMAP_LINE_START + ((ROADMAP_LINE_END - ROADMAP_LINE_START) * i) / 4) * 10) / 10;
