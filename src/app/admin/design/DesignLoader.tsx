"use client";

import dynamic from "next/dynamic";
import type { AdminContent } from "@/lib/pageContent";

/* 이 브라우저의 작성 중 초안(localStorage)을 함께 읽기 때문에 클라이언트에서만 렌더한다 */
const DesignMode = dynamic(() => import("./DesignMode"), {
  ssr: false,
  loading: () => <p style={{ padding: 40, textAlign: "center", color: "#8b9089" }}>디자인 모드를 불러오는 중…</p>,
});

export default function DesignLoader({ server }: { server: AdminContent }) {
  return <DesignMode server={server} />;
}
