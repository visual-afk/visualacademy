"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SearchIcon } from "@/components/site/SiteHeader";
import { COMPANY } from "@/data/site";
import { runSearch, type SearchClassInfo, type SearchResult } from "@/lib/search";

/** 히어로 내부 검색 — 입력 중 220ms 디바운스로 결과 갱신, Enter/버튼은 즉시 검색 (12.08: 아래 예시 질문 줄은 삭제) */
export default function HeroSearch({
  placeholder = "예) 복구매직 어떻게 배우나요?",
  classes,
}: {
  placeholder?: string;
  /** 실제 클래스 목록 — 가지치기 규칙으로 찾은 수업의 이름·소개를 최신으로 보여준다 */
  classes?: SearchClassInfo[];
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (debounce.current) clearTimeout(debounce.current);
  }, []);

  const search = (q: string, scroll = true) => {
    const r = runSearch(q, classes);
    if (!r) return;
    setResult(r);
    if (scroll) requestAnimationFrame(() => boxRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  const onInput = (v: string) => {
    setQuery(v);
    if (debounce.current) clearTimeout(debounce.current);
    if (!v.trim()) {
      setResult(null);
      return;
    }
    debounce.current = setTimeout(() => search(v, false), 220);
  };

  return (
    <>
      <div className="searchbox" id="search">
        <input
          id="heroSearch"
          type="text"
          placeholder={placeholder}
          value={query}
          onChange={(e) => onInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) search(query);
          }}
        />
        <button type="button" className="btn btn-mint" aria-label="검색" onClick={() => search(query)}>
          <SearchIcon size={20} stroke={2.2} />
        </button>
      </div>
      {result && (
        <div className="results" ref={boxRef} key={result.text}>
          <div className="results-card">
            <p className="rt">{result.tag}</p>
            <p className="rd">{result.text}</p>
            <div className="results-list">
              {result.kind === "empty" ? (
                <p className="results-empty">
                  원하는 답을 못 찾으셨나요? 카카오톡 채널 <b>{COMPANY.kakao}</b> 또는 <b>{COMPANY.phone}</b>로 문의해주세요.{" "}
                  <a href={COMPANY.kakaoUrl} target="_blank" rel="noopener noreferrer">상담 신청하기</a>
                </p>
              ) : (
                result.items.map((item) => (
                  <Link key={item.title} className="rlink" href={item.href}>
                    <span className="rtype">{item.type}</span>
                    <p className="rtitle">{item.title}</p>
                    <p className="rsnippet">{item.snippet}</p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
