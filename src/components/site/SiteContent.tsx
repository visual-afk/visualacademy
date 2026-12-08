"use client";

import { createContext, useContext } from "react";
import { DEF_LOGIN, DEF_MAIN, type LoginContent, type MainContent } from "@/data/siteContent";

/*
 * 디자인 모드 게시본 — 루트 레이아웃이 서버에서 읽어(캐시) 내려 준다.
 * 상단 메뉴·푸터·환불 규정 팝업은 메인 페이지 콘텐츠, 로그인·가입은 로그인 콘텐츠를 쓴다.
 * 공급자 밖(관리자 미리보기 등)에서는 기본값.
 */
type SiteContent = { main: MainContent; login: LoginContent };
const Ctx = createContext<SiteContent>({ main: DEF_MAIN, login: DEF_LOGIN });

export function SiteContentProvider({ value, children }: { value: SiteContent; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useMainContent = () => useContext(Ctx).main;
export const useLoginContent = () => useContext(Ctx).login;
