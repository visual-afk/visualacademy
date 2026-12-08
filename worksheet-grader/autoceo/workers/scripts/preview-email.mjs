// 이메일 렌더러 미리보기 (Claude/Supabase 없이 결정적 부분 검증).
// 사용: npm run preview:email  →  /tmp/autoceo-part0-preview.html 열림
import { buildPart0Email } from '../src/lib/email-part0.ts';
import { writeFileSync } from 'node:fs';

const data = {
  step1: { capital: 20000, designerCount: 5, revenuePerDesigner: 2000, profitMargin: 15,
    vision5y: '매장 3개 정도 하고 있을 것 같아요', firstWish: '엄마 집 해드리기' },
  step2: { agencyName: '솔라살롱', ceoName: '이유경', slogan: '동네에서 제일 예쁜 애들만 있는 곳',
    artists: [
      { name: '솔', concepts: ['청순'], service: '결마지', targetRevenue: 2000 },
      { name: '콜라', concepts: ['걸크러쉬','키치'], service: '염색', targetRevenue: 2200 },
    ], signed: true },
  step3: { decisions: [
    { cardId: 1, choice: '단가를 올린다', reason: '예약판이 꽉 찼으니 가격 신호로 보고 재방 많은 시술부터 올려요' },
    { cardId: 2, choice: '인수하지 않는다', reason: '디자이너가 자산인데 다 나가니 껍데기예요' },
    { cardId: 3, choice: '2호점을 준비한다', reason: '2천 넘으면 세금 50%라 자산으로 남겨야죠' },
    { cardId: 4, choice: '세일즈·CS 교육을 시킨다', reason: '컴플레인이 없으니 기술 문제가 아니에요' },
    { cardId: 5, choice: '직접 시술한다', reason: '당장 500이 크니까요' },
  ] },
  step4: { statement: '디자이너를 스타로 만드는' },
};

const feedback = {
  casting_feedback: ['솔은 이름과 컨셉이 붙어 있어 고객이 상상한 대로 만나게 돼요.'],
  growth_note: '디자이너 5명 × 2,000이 월 1억 구조예요. 회수 14개월은 강의의 3년보다 빠른 계산이라 첫해는 1.5~2배로 보시면 돼요.',
  vision_feedback: '매장 3개면 월 순익 4,500만원. 여기에 솔·콜라가 어디 있을지 넣으면 진짜 계획이 돼요.',
  decision_feedback: [
    { card_id: 1, key_line: '꽉 찬 예약판은 가격을 올릴 신호', commentary: '예약이 밀렸다는 건 가격이 싸다는 뜻이에요. 재방 많은 시술부터 1~2만원씩 올려보세요.' },
    { card_id: 2, key_line: '미용실 자산은 인테리어가 아니라 사람', commentary: '디자이너가 빠진 매장은 껍데기예요. 5천이 싼 게 아니라 사람이 빠진 값이고요.' },
    { card_id: 3, key_line: '순익 2천 넘으면 분리가 답', commentary: '2천 초과분은 세율 50%예요. 세금은 사라지고 매장은 자산으로 남아요.' },
    { card_id: 4, key_line: '컴플레인 없는 재방 정체는 CS 문제', commentary: '기술이 아니라 다시 올 이유를 못 만든 거예요. 약속과 칭찬 한마디가 빠졌어요.' },
    { card_id: 5, key_line: '대표는 무대에 서지 않아요', commentary: '내가 시술한 500은 멈추면 사라지고, 디자이너를 키운 500은 내가 없어도 나와요.' },
  ],
  well_done: ['3번에서 세금 구간까지 보고 2호점을 택하셨어요.', '2번에서 사람이 자산이라는 판단이 정확해요.'],
  to_improve: ['5번은 대표님이 직접 나서는 쪽으로 갈렸어요. 여기만 뒤집으면 나머지가 따라와요.'],
  statement_feedback: '이 문장 그대로 가져가세요. 목적어가 사람이라 오토사장의 정의예요.',
  closing: '판단의 큰 줄기는 이미 잡혀 있어요. 이제 PART 1에서 오토사장이 실제로 뭘 하는지 다룹니다.',
};

const { subject, html } = buildPart0Email({ data, feedback });
console.log('SUBJECT:', subject);
writeFileSync('/tmp/autoceo-part0-preview.html', html, 'utf8');
console.log('→ /tmp/autoceo-part0-preview.html');
