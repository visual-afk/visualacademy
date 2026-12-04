"use client";

import { loadTossPayments, type TossPaymentsWidgets } from "@tosspayments/tosspayments-sdk";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

export type PendingOrder = { orderNo: string; amount: number; orderName: string; customerKey: string };

/** 신청·결제 화면의 요약 박스에 있는 결제 버튼이 부르는 손잡이 */
export type TossWidgetHandle = { pay: () => Promise<void> };

/**
 * 토스 결제위젯 — 결제수단·약관 UI 를 그린다. 결제 버튼은 신청·결제 화면 오른쪽 요약 박스에 있고(ref.pay),
 * 누르면 토스 결제창 → /checkout/success 로 돌아온다. (12.04 시안: 정보 입력과 결제를 한 화면으로 — 결제 호출 자체는 그대로)
 */
export default function TossWidget({
  ref,
  order,
  customer,
  slug,
  onReadyChange,
}: {
  ref?: Ref<TossWidgetHandle>;
  order: PendingOrder;
  customer: { name: string; phone: string; email: string };
  slug: string;
  onReadyChange?: (ready: boolean) => void;
}) {
  const widgets = useRef<TossPaymentsWidgets | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const toss = await loadTossPayments(process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY!);
        const w = toss.widgets({ customerKey: order.customerKey });
        await w.setAmount({ currency: "KRW", value: order.amount });
        await Promise.all([
          w.renderPaymentMethods({ selector: "#toss-methods", variantKey: "DEFAULT" }),
          w.renderAgreement({ selector: "#toss-agreement", variantKey: "AGREEMENT" }),
        ]);
        if (cancelled) return;
        widgets.current = w;
        setReady(true);
      } catch {
        if (!cancelled) setError("결제 화면을 불러오지 못했어요. 새로고침 후 다시 시도해주세요.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [order]);

  useEffect(() => {
    onReadyChange?.(ready);
  }, [ready, onReadyChange]);

  const pay = async () => {
    if (!widgets.current) return;
    setError("");
    try {
      await widgets.current.requestPayment({
        orderId: order.orderNo,
        orderName: order.orderName,
        successUrl: `${location.origin}/checkout/success`,
        failUrl: `${location.origin}/checkout/fail?cls=${encodeURIComponent(slug)}`,
        customerName: customer.name,
        customerMobilePhone: customer.phone.replace(/\D/g, ""),
        ...(customer.email ? { customerEmail: customer.email } : {}),
      });
    } catch (e) {
      // 결제창을 닫은 경우 등 — 화면에 그대로 머문다
      const msg = (e as { message?: string }).message;
      if (msg) setError(msg);
    }
  };

  useImperativeHandle(ref, () => ({ pay }));

  return (
    <div className="toss-box">
      {!ready && !error && <p className="toss-loading">결제 수단을 불러오는 중…</p>}
      <div id="toss-methods" />
      <div id="toss-agreement" />
      {error && <p className="err" style={{ textAlign: "center" }}>{error}</p>}
      <p className="tax-note toss-order-no">주문번호 {order.orderNo}</p>
    </div>
  );
}
