"use client";

import { useEffect, useRef, useState } from "react";

/*
 * 오시는 길 지도 (12.08) — 네이버 지도.
 * NEXT_PUBLIC_NAVER_MAP_CLIENT_ID(네이버 클라우드 플랫폼 Maps Client ID)가 있으면 지도를 그려 넣고,
 * 없으면(키 발급 전) 키 없이 되는 지도(구글 지도 퍼가기)를 보여 주고, 아래 '네이버 지도에서 길찾기' 버튼으로 네이버 지도를 새 창으로 연다.
 */
const CLIENT_ID = process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID ?? "";

type NaverMaps = {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => unknown;
  Marker: new (opts: Record<string, unknown>) => unknown;
  LatLng: new (lat: number, lng: number) => unknown;
  Service?: { geocode: (q: { query: string }, cb: (status: unknown, res: { v2?: { addresses?: { x: string; y: string }[] } }) => void) => void };
};
declare global {
  interface Window { naver?: { maps: NaverMaps } }
}

function loadSdk(): Promise<NaverMaps> {
  if (window.naver?.maps?.Service) return Promise.resolve(window.naver.maps);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(CLIENT_ID)}&submodules=geocoder`;
    s.async = true;
    s.onload = () => (window.naver?.maps ? resolve(window.naver.maps) : reject(new Error("naver maps")));
    s.onerror = () => reject(new Error("naver maps"));
    document.head.appendChild(s);
  });
}

export default function NaverMap({ address, query, place }: { address: string; query: string; place: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  /* 장소 검색 화면 — 거기서 '길찾기(도착)'를 누르면 바로 길안내 */
  const link = `https://map.naver.com/p/search/${encodeURIComponent(query)}`;

  useEffect(() => {
    if (!CLIENT_ID || !boxRef.current) return;
    let alive = true;
    loadSdk()
      .then((maps) => {
        maps.Service?.geocode({ query: address }, (_status, res) => {
          const a = res?.v2?.addresses?.[0];
          if (!alive || !boxRef.current) return;
          if (!a) { setFailed(true); return; }
          const pos = new maps.LatLng(Number(a.y), Number(a.x));
          const map = new maps.Map(boxRef.current, { center: pos, zoom: 17, scaleControl: false, mapDataControl: false });
          new maps.Marker({ position: pos, map, title: place });
        });
      })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [address, place]);

  if (!CLIENT_ID || failed) {
    return (
      <div className="map-wrap">
        <iframe
          className="map-frame"
          title={`${place} 지도`}
          src={`https://maps.google.com/maps?q=${encodeURIComponent(query)}&hl=ko&z=17&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
        <div className="map-links">
          <a className="btn btn-sm map-btn" href={link} target="_blank" rel="noopener noreferrer">네이버 지도에서 길찾기 ↗</a>
        </div>
      </div>
    );
  }
  return (
    <div className="map-wrap">
      <div ref={boxRef} className="map-box map-live" aria-label={`${place} 위치 지도`} />
      <a className="btn btn-sm map-btn map-open" href={link} target="_blank" rel="noopener noreferrer">네이버 지도에서 길찾기 ↗</a>
    </div>
  );
}
