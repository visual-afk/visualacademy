"use client";

import { useState, type ChangeEvent } from "react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { IMAGE_BUCKET } from "@/lib/uploads";

/* 구매평 쓰기 (마이페이지) — 별점 · 내용(10자 이상) · 사진 3장까지. 저장하면 적립금(글 1,000원 / 사진 1,500원) */
const MAX_IMAGES = 3;
const MIN = 10;
const MAX = 1000;

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "저장하지 못했어요. 잠시 후 다시 시도해주세요.");
  return data as T;
}

export default function ReviewModal({ orderId, title, onClose, onDone }: { orderId: string; title: string; onClose: () => void; onDone: (points: number) => void }) {
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function addPhoto(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (images.length >= MAX_IMAGES) return setErr(`사진은 ${MAX_IMAGES}장까지 올릴 수 있어요`);
    setBusy(true);
    setErr("");
    try {
      const { path, token, publicUrl } = await post<{ path: string; token: string; publicUrl: string }>("/api/me/reviews/upload", { contentType: f.type, size: f.size });
      const { error } = await getBrowserSupabase().storage.from(IMAGE_BUCKET).uploadToSignedUrl(path, token, f, { contentType: f.type });
      if (error) throw new Error("사진을 올리지 못했어요. 잠시 후 다시 시도해주세요.");
      setImages((l) => [...l, publicUrl]);
    } catch (er) {
      setErr((er as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (body.trim().length < MIN) return setErr(`구매평은 ${MIN}자 이상 적어 주세요`);
    setBusy(true);
    setErr("");
    try {
      const r = await post<{ points: number }>("/api/me/reviews", { orderId, rating, body, images });
      onDone(r.points);
    } catch (er) {
      setErr((er as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal-box rv-box" role="dialog" aria-modal="true" aria-labelledby="rvT">
        <h3 id="rvT">구매평 쓰기</h3>
        <p className="rv-cls">{title}</p>
        <div className="rv-stars" role="radiogroup" aria-label="별점">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}점`} className={n <= rating ? "on" : ""} onClick={() => setRating(n)}>★</button>
          ))}
        </div>
        <textarea rows={5} maxLength={MAX} placeholder="수업은 어떠셨나요? 다른 수강생에게 도움이 되도록 10자 이상 남겨 주세요" value={body}
          onChange={(e) => { setBody(e.target.value); setErr(""); }} aria-label="구매평 내용" />
        <div className="rv-photos">
          {images.map((src) => (
            <span key={src} className="rv-ph">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" />
              <button type="button" aria-label="사진 빼기" onClick={() => setImages((l) => l.filter((x) => x !== src))}>×</button>
            </span>
          ))}
          {images.length < MAX_IMAGES && (
            <label className="rv-add">
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={addPhoto} disabled={busy} />
              + 사진
            </label>
          )}
        </div>
        <p className="rv-note">적립금 · 글 1,000원 / 사진을 함께 올리면 1,500원 · 남긴 구매평은 강의 상세에 이름을 가려서 보여요</p>
        {err && <p className="rv-err" role="alert">{err}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose}>닫기</button>
          <button type="button" className="btn btn-mint" disabled={busy} onClick={submit}>{busy ? "저장 중…" : "등록하기"}</button>
        </div>
      </div>
    </div>
  );
}
