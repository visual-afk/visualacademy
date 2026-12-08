// 김칫국 시뮬레이터 계산 (PRD PART0 §4-1). 프론트/이메일/AInput 공용 기준.
import type { Part0Step1, Part0Data } from './types';

export interface Part0Numbers {
  monthlyRevenue: number; // 월매출 (만원)
  monthlyProfit: number; // 월 순이익 (만원)
  yearlyProfit: number; // 연 순이익 (만원)
  paybackMonths: number | null; // 투자금 회수 개월 (순이익 0이면 null)
  profit2y: number; // 2년 뒤(2호점) 월 순이익
  yearly2y: number;
  profit5y: number; // 5년 뒤(5호점) 월 순이익
  yearly5y: number;
  dailyRevenuePerDesigner: number; // 1인 하루 매출 (월목표 ÷ 20)
}

export function computePart0Numbers(s: Part0Step1): Part0Numbers {
  const monthlyRevenue = s.designerCount * s.revenuePerDesigner;
  const monthlyProfit = Math.round(monthlyRevenue * (s.profitMargin / 100));
  const yearlyProfit = monthlyProfit * 12;
  const paybackMonths = monthlyProfit > 0 ? Math.ceil(s.capital / monthlyProfit) : null;
  const profit2y = monthlyProfit * 2;
  const profit5y = monthlyProfit * 5;
  return {
    monthlyRevenue,
    monthlyProfit,
    yearlyProfit,
    paybackMonths,
    profit2y,
    yearly2y: profit2y * 12,
    profit5y,
    yearly5y: profit5y * 12,
    dailyRevenuePerDesigner: Math.round(s.revenuePerDesigner / 20),
  };
}

// 아티스트 목표매출 합계 (STEP2 정합성 검사용)
export function artistsTargetSum(data: Part0Data): number {
  return (data.step2.artists ?? []).reduce((sum, a) => sum + (Number(a.targetRevenue) || 0), 0);
}
