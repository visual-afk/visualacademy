// PART 0 결재 카드 5장 — 이메일 상황 라벨 + 정답(내부 판정용).
// 첨삭 본문/톤은 rubric(첨삭기준서 §6-3)이 결정하고, 여기 값은 렌더러 라벨과
// AI user content 구성에 쓰인다. 화면에는 정답을 노출하지 않는다(첨삭기준서 §3).
export interface Part0Card {
  id: number;
  situation: string; // 이메일 "상황" 라벨
  options: string[]; // 선택지 원문 (프론트 choice 값과 일치)
  answer: string; // 정답 선택지 (내부 판정용)
}

export const PART0_CARDS: Part0Card[] = [
  {
    id: 1,
    situation: '예약판이 3주치 꽉 찼어요',
    options: ['단가를 올린다', '프로모션을 돌린다', '디자이너를 더 뽑는다'],
    answer: '단가를 올린다',
  },
  {
    id: 2,
    situation: '시세보다 5천만원 싼 매물, 디자이너 2명이 이번 달에 나감',
    options: ['인수한다', '인수하지 않는다'],
    answer: '인수하지 않는다',
  },
  {
    id: 3,
    situation: '이번 달 순이익 2,200만원',
    options: ['지금 구조를 그대로 유지한다', '2호점을 준비한다'],
    answer: '2호점을 준비한다',
  },
  {
    id: 4,
    situation: '컴플레인은 없는데 3개월째 재방이 안 늘어요',
    options: ['기술 교육을 시킨다', '세일즈·CS 교육을 시킨다', '조금 더 지켜본다'],
    answer: '세일즈·CS 교육을 시킨다',
  },
  {
    id: 5,
    situation: '내가 직접 시술하면 월매출이 500만원 더 나와요',
    options: ['직접 시술한다', '직접 시술하지 않는다'],
    answer: '직접 시술하지 않는다',
  },
];

export function getCard(id: number): Part0Card | undefined {
  return PART0_CARDS.find((c) => c.id === id);
}
