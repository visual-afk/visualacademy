"use client";

import { useEffect, useRef, useState } from "react";
import { COMPANY } from "@/data/site";
import type { WsState } from "@/lib/twokplan";
import type { CourseVideo, WorksheetSync } from "@/lib/vod";

/*
 * 강의 아래 워크시트 — 기존 2000플랜·오토사장반 위젯을 iframe 으로 띄운다 (public/worksheets, scripts/sync-worksheet-widgets.mjs).
 * 이메일은 묻지 않는다: 회원을 구분하는 주소(twokplan.worksheetIdentity)를 위젯에 미리 넣고, 위젯의 이메일 칸은 숨긴다(?site=1).
 * 채점은 기존 Workers 가 하고, 결과는 여기(결과 HTML iframe)에서 보고 카카오 알림톡으로 알린다 (메일은 안 보냄).
 */

const CHANNEL_URL = `https://pf.kakao.com/${COMPANY.kakao}/friend`;
/** 채점 중이면 이만큼마다 다시 확인 (보통 1~3분) */
const POLL_MS = 20_000;
const POLL_MAX = 30;

const widgetUrl = (v: CourseVideo, email: string) => {
  const ws = v.ws!;
  const q = new URLSearchParams({ email, site: "1" });
  if (ws.source === "2000plan") {
    q.set("part", String(ws.part));
    q.set("lecture", String(ws.lecture ?? 0));
    return `/worksheets/2000plan.html?${q}`;
  }
  return `/worksheets/autoceo-part${ws.part}.html?${q}`;
};

type Props = {
  classId: number;
  video: CourseVideo;
  watched: boolean;
  /** 워크시트에서 이 회원을 구분하는 주소 (묻지 않음) */
  email: string;
  state: WsState | undefined;
  /** 카카오톡 채널 친구면 true — 아니거나 모르면 채널 추가를 권한다 */
  channelAdded: boolean;
  onSync: (s: WorksheetSync) => void;
};

export default function WorksheetPanel({ classId, video, watched, email, state, channelAdded, onSync }: Props) {
  const [rewrite, setRewrite] = useState(false);
  const [showResult, setShowResult] = useState(true);
  const [height, setHeight] = useState(720);
  const [resultHeight, setResultHeight] = useState(640);
  const [resultError, setResultError] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const sync = async () => {
    const res = await fetch(`/api/me/courses/${classId}/worksheets`, { method: "POST" }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (!res?.ok) throw new Error(d?.error ?? "확인하지 못했어요");
    onSync(d as WorksheetSync);
    return d as WorksheetSync;
  };

  // 위젯에서 제출 성공 → 서버가 2000플랜 DB 를 다시 보고 다음 강의를 연다
  useEffect(() => {
    const onMessage = async (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || e.data?.source !== "va-worksheet") return;
      if (e.data.type === "height") setHeight(Math.max(720, Number(e.data.h) || 0));
      if (e.data.type === "submitted") {
        // 워커는 저장한 뒤에 응답하지만, 혹시 늦으면 한 번 더 본다
        const s = await sync().catch(() => null);
        if (!s?.states[video.id]) setTimeout(() => sync().catch(() => {}), 3000);
        setRewrite(false);
        setShowResult(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 강의가 바뀔 때만 다시 건다
  }, [video.id]);

  // 채점 중이면 결과가 나올 때까지 가끔 다시 확인 (알림톡도 가지만, 화면에 있으면 바로 보이게)
  const grading = state?.status === "grading";
  useEffect(() => {
    if (!grading) return;
    let n = 0;
    const t = setInterval(() => {
      if (++n > POLL_MAX) clearInterval(t);
      sync().catch(() => {});
    }, POLL_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 강의·상태가 바뀔 때만
  }, [grading, video.id]);

  const fitResult = (el: HTMLIFrameElement) => {
    try {
      const doc = el.contentDocument;
      if (!doc || doc.contentType === "application/json") return setResultError(true);
      setResultError(false);
      setResultHeight(Math.max(320, doc.documentElement.scrollHeight + 8));
    } catch {
      /* 높이를 못 재면 기본 높이로 둔다 */
    }
  };

  const channel = !channelAdded && (
    <div className="ws-channel">
      <p>
        <b>비주얼아카데미 카카오톡 채널을 추가해 주세요</b>
        채점이 끝나면 카카오톡으로 알려드려요. 채널을 추가해 두면 강의 소식도 놓치지 않아요.
      </p>
      <a className="btn ws-kakao" href={CHANNEL_URL} target="_blank" rel="noopener noreferrer">채널 추가하기</a>
    </div>
  );

  return (
    <section className="ws-panel">
      <div className="ws-head">
        <h2>워크시트</h2>
        <p>강의 내용을 내 매장에 대입해 써 보세요. 제출하면 AI 첨삭 결과가 이곳에 나오고 카카오톡으로 알려드려요.</p>
      </div>

      {!watched ? (
        <p className="ws-wait">영상을 끝까지 보면 워크시트를 쓸 수 있어요. 워크시트를 내야 다음 강의가 열려요.</p>
      ) : (
        <>
          {channel}
          {state && (
            <div className="ws-status">
              <p>
                {state.status === "scored" ? (
                  <><b>✓ 채점이 끝났어요</b> · AI 첨삭 결과를 확인해 보세요</>
                ) : (
                  <><b>✓ 제출했어요</b> · AI가 채점하고 있어요. 보통 몇 분 걸리고, 끝나면 여기에 결과가 나오고 카카오톡으로 알려드려요</>
                )}
              </p>
              <div className="ws-actions">
                {state.status === "scored" && !rewrite && (
                  <button type="button" className="link-btn" onClick={() => setShowResult((r) => !r)}>{showResult ? "결과 접기" : "결과 보기"}</button>
                )}
                <button type="button" className="link-btn" onClick={() => setRewrite((r) => !r)}>{rewrite ? "닫기" : "다시 제출하기"}</button>
              </div>
            </div>
          )}
          {state?.status === "scored" && showResult && !rewrite && (
            <>
              <iframe
                key={`${video.id}-${state.at}`}
                className="ws-result"
                src={`/api/me/courses/${classId}/worksheets/result?video=${encodeURIComponent(video.id)}&t=${encodeURIComponent(state.at)}`}
                title={`${video.title} AI 첨삭 결과`}
                sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                style={{ height: resultHeight }}
                onLoad={(e) => fitResult(e.currentTarget)}
              />
              {resultError && <p className="ws-wait">결과를 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>}
            </>
          )}
          {(!state || rewrite) && (
            <iframe
              ref={frame}
              key={`${video.id}-${email}`}
              className="ws-frame"
              src={widgetUrl(video, email)}
              title={`${video.title} 워크시트`}
              style={{ height }}
            />
          )}
        </>
      )}
    </section>
  );
}
