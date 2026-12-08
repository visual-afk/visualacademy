"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/common/useToast";
import { ROUTES } from "@/data/site";
import { SUMMARY_MAX, type ClassInput } from "@/lib/classInput";
import { sessionDatesLabel, taxBreakdown, weekday, won } from "@/lib/format";
import { discountPct, mmdd, saleDday, saleState } from "@/lib/pricing";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { IMAGE_BUCKET, IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/uploads";
import { getListSwitches } from "@/data/siteContent";
import { stepLabel } from "@/lib/status";
import type { AcademyClass, ClassCategory, ClassSale, PriceOption, RoadmapStep, SaleStatus, TaxType } from "@/lib/types";
import DetailHtmlEditor from "./DetailHtmlEditor";

type Tab = "basic" | "content";
type OpType = "offline" | "waitlist" | "online";
type Slot = "thumb" | "banner" | "detail";
type Shape = "square" | "wide" | "tall";
type DetailLen = "short" | "medium" | "long";

/**
 * 업로드 이미지 상태 — 샘플(프리셋, 저장 안 됨) 또는 실제 이미지.
 * file 이 있으면 아직 안 올린 로컬 파일(url 은 미리보기용), 없으면 이미 저장소에 있는 이미지.
 */
type Img =
  | { kind: "preset"; bg: string; ratio?: string; shape?: Shape }
  | { kind: "file"; url: string; w: number; h: number; file?: File }
  | null;

async function api<T = unknown>(url: string, method: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "저장하지 못했어요. 잠시 후 다시 시도해주세요.");
  return data as T;
}

/** 로컬 파일 1장을 저장소에 올리고 공개 주소를 돌려준다 */
async function uploadImage(classId: number, slot: Slot, file: File): Promise<string> {
  const { path, token, publicUrl } = await api<{ path: string; token: string; publicUrl: string }>("/api/admin/uploads", "POST", {
    classId, slot, contentType: file.type, size: file.size,
  });
  const { error } = await getBrowserSupabase().storage.from(IMAGE_BUCKET).uploadToSignedUrl(path, token, file, { contentType: file.type });
  if (error) throw new Error("이미지를 올리지 못했어요. 잠시 후 다시 시도해주세요.");
  return publicUrl;
}

/** 클래스 목록 페이지의 "4단계 로드맵" 스위치 (디자인 모드) */
const LIST_ROAD_ON = getListSwitches().list.road;
const draftKey = (id: number) => `va-class-draft-${id}`;

const CATS: { key: ClassCategory; label: string }[] = [
  { key: "정석", label: "디자이너의 정석" },
  { key: "특강", label: "단독 특강" },
  { key: "세미나", label: "세미나" },
  { key: "경영", label: "경영·컨설팅" },
  { key: "온라인", label: "온라인" },
];
const TYPES: { key: OpType; label: string }[] = [
  { key: "offline", label: "기수제 (일정 확정)" },
  { key: "waitlist", label: "개설 대기" },
  { key: "online", label: "온라인" },
];
const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

/**
 * 수업 날짜 여러 개 (12.08)
 * - pick: 수강생이 날짜 하나를 골라 구매 (줄마다 정원, 비우면 기본 정원)
 * - all: 한 번 결제로 모든 날짜 참석 (여러 회차, 줄별 정원 없음)
 * 아직 DB 에는 첫 번째 날짜만 기존 date 칸에 저장된다. 나머지 날짜·방식·줄별 정원은 백엔드 연결 전.
 */
type DateMode = "pick" | "all";
type DateRow = { date: string; cap: string };
const DATE_MODES: { key: DateMode; label: string; hint: string }[] = [
  { key: "pick", label: "날짜 중 하나를 골라 수강", hint: "수강생이 아래 날짜 중 하나를 고른 뒤 구매해요. 날짜마다 정원을 따로 둘 수 있어요." },
  { key: "all", label: "모든 날짜에 수업 (여러 회차)", hint: "한 번 결제하면 아래 날짜에 모두 참석하는 수업이에요. 예) 한 달에 2번 진행하는 수업" },
];

const IMG_COLORS: Record<Shape, string> = {
  square: "linear-gradient(135deg,#a8d9d5,#6fbab5)",
  wide: "linear-gradient(135deg,#dfe6e2,#c8d3cc)",
  tall: "linear-gradient(135deg,#f0c9c2,#dba59b)",
};
const SHAPE_LABEL: Record<Shape, string> = { square: "정사각형", wide: "가로형", tall: "세로형" };
const TARGET_SHAPE: Record<"thumb" | "banner", Shape> = { thumb: "square", banner: "wide" };
const DETAIL_COLORS: Record<DetailLen, string> = {
  short: "linear-gradient(180deg,#a8d9d5,#6fbab5)",
  medium: "linear-gradient(180deg,#dfe6e2 0%,#c8d3cc 50%,#a9b4ae 100%)",
  long: "linear-gradient(180deg,#f0c9c2 0%,#dba59b 33%,#c98d82 66%,#a97169 100%)",
};
/** 숫자가 클수록 세로로 더 긺 — 상세 이미지는 업로드한 길이 그대로 보여준다 */
const DETAIL_RATIO: Record<DetailLen, string> = { short: "3/4", medium: "3/5.5", long: "3/8" };
const DETAIL_LABEL: Record<DetailLen, string> = {
  short: "짧은 샘플 (약 1200×1600)",
  medium: "보통 길이 샘플 (약 1200×2200)",
  long: "긴 샘플 (약 1200×3200, 실제 상세페이지 흔한 길이)",
};

function shapeOf(img: Img): Shape | null {
  if (!img) return null;
  if (img.kind === "preset") return img.shape ?? null;
  const r = img.w / img.h;
  if (Math.abs(r - 1) < 0.05) return "square";
  return r > 1 ? "wide" : "tall";
}
function bannerRatioOk(img: Img) {
  if (!img) return true;
  if (img.kind === "preset") return img.shape === "wide";
  return Math.abs(img.w / img.h - 2) < 0.15;
}
function imgStyle(img: Img): React.CSSProperties {
  if (!img) return {};
  if (img.kind === "preset") return { background: img.bg, ...(img.ratio ? { aspectRatio: img.ratio } : {}) };
  return { backgroundImage: `url(${img.url})`, backgroundSize: "cover", backgroundPosition: "center" };
}

/**
 * 클래스 등록·편집 폼. 프로토타입(10.14)에서 기본 정보와 콘텐츠 관리가 별도 화면으로 분리돼
 * mode 로 두 화면을 나눠 렌더한다 — basic: /admin/classes/new, /admin/classes/[id]/edit · content: /admin/classes/[id]/content
 */
type OptionDraft = { label: string; price: string; listPrice: string; earlyPrice: string; earlyUntil: string };
const emptyOption = (): OptionDraft => ({ label: "", price: "", listPrice: "", earlyPrice: "", earlyUntil: "" });
/** 기간 할인 입력 — 시작일은 비우면 바로 */
type SaleDraft = { price: string; from: string; until: string; label: string };

/** 숫자만 남겨 1,234,000 형태로 */
const fmtWon = (v: string) => {
  const raw = v.replace(/[^0-9]/g, "");
  return raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
};

export default function ClassForm({ mode, src, listRoadOn = LIST_ROAD_ON }: { mode: Tab; src?: AcademyClass; /** 클래스 목록 로드맵 스위치 (게시본) */ listRoadOn?: boolean }) {
  const router = useRouter();
  const classId = src?.id;
  const { toast, showToast } = useToast();
  const tab = mode;
  /* ── 기본 정보 ── */
  const [name, setName] = useState(src?.name ?? "");
  const [cat, setCat] = useState<ClassCategory>(src?.cat ?? "정석");
  const [type, setType] = useState<OpType>(
    !src ? "offline" : src.type === "online" ? "online" : src.type === "waitlist" || src.type === "upcoming" ? "waitlist" : "offline",
  );
  const [step, setStep] = useState<RoadmapStep | null>(src?.step ?? null);
  /* 수업 날짜 줄 — 편집이면 저장된 날짜들(없으면 개강일 하나)이 들어온다 */
  const [dateRows, setDateRows] = useState<DateRow[]>(
    src?.sessions?.length
      ? src.sessions.map((s) => ({ date: s.date, cap: s.capacity != null ? String(s.capacity) : "" }))
      : [{ date: src?.date ?? "", cap: "" }],
  );
  const [dateMode, setDateMode] = useState<DateMode>(src?.dateMode ?? "pick");
  const [day, setDay] = useState(src?.day && DAYS.includes(src.day) ? src.day : "월");
  const [timeFrom, setTimeFrom] = useState(src?.time?.split("~")[0] ?? "13:00");
  const [timeTo, setTimeTo] = useState(src?.time?.split("~")[1] ?? "18:00");
  const [capacity, setCapacity] = useState(src?.baseCapacity ?? src?.capacity ?? 8);
  const [place, setPlace] = useState(src?.place && src.type !== "seminar" ? src.place : "강남 본원");
  const [seminarPlace, setSeminarPlace] = useState(src?.type === "seminar" ? src.place ?? "" : "코엑스 컨퍼런스룸 B");
  const [months, setMonths] = useState(src?.months ?? 9);
  const [price, setPrice] = useState(src?.price != null ? src.price.toLocaleString("ko-KR") : "");
  /* 가격 옵션 (예: 4회 / 10회) — 있으면 단일 가격 대신 고객이 하나를 골라 결제한다 */
  const [options, setOptions] = useState<OptionDraft[]>(
    () =>
      src?.options?.map((o) => ({
        label: o.label,
        price: o.price.toLocaleString("ko-KR"),
        listPrice: o.listPrice ? o.listPrice.toLocaleString("ko-KR") : "",
        earlyPrice: o.earlyPrice != null ? o.earlyPrice.toLocaleString("ko-KR") : "",
        earlyUntil: o.earlyUntil ?? "",
      })) ?? [],
  );
  const [saleStatus, setSaleStatus] = useState<SaleStatus>(src?.saleStatus ?? "on");
  /* 기간 할인 (옵션 없는 클래스) — 정가는 그대로, 기간 안에서만 할인가로 결제 */
  const [sale, setSale] = useState<SaleDraft | null>(() =>
    src?.sale ? { price: src.sale.price.toLocaleString("ko-KR"), from: src.sale.from ?? "", until: src.sale.until, label: src.sale.label ?? "" } : null,
  );
  const setSaleField = (change: Partial<SaleDraft>) => setSale((v) => (v ? { ...v, ...change } : v));
  const setOpt = (i: number, change: Partial<OptionDraft>) => setOptions(options.map((x, j) => (j === i ? { ...x, ...change } : x)));
  const [taxType, setTaxType] = useState<TaxType>(src?.taxType ?? "exempt");
  const [summary, setSummary] = useState(src?.summary ?? "");
  const [forWhom, setForWhom] = useState(src?.detail?.checklist.join("\n") ?? "");
  const [prep, setPrep] = useState(src?.detail?.prep ?? "");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  /* ── 콘텐츠 관리 ── */
  const saved = (slot: Slot): Img => {
    const url = src?.images?.[slot];
    return url ? { kind: "file", url, w: 0, h: 0 } : null;
  };
  const [images, setImages] = useState<Record<Slot, Img>>(() => ({ thumb: saved("thumb"), banner: saved("banner"), detail: saved("detail") }));
  /* 상세 본문(글·사진) — 아임웹에서 옮겨 온 본문도 여기서 고친다. 바꿨을 때만 저장 */
  const [detailHtml, setDetailHtml] = useState(src?.detail?.detailHtml ?? "");
  const [htmlDirty, setHtmlDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<"pc" | "mobile">("pc");
  const [guide, setGuide] = useState(false);
  const [ctx, setCtx] = useState<{ slot: Slot; x: number; y: number } | null>(null);
  const fileInputs = { thumb: useRef<HTMLInputElement>(null), banner: useRef<HTMLInputElement>(null), detail: useRef<HTMLInputElement>(null) };
  const objectUrls = useRef<string[]>([]);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  /* 저장된 이미지는 크기를 몰라 한 번 읽어서 비율 경고·상세 길이에 쓴다 */
  useEffect(() => {
    (["thumb", "banner", "detail"] as Slot[]).forEach((slot) => {
      const url = src?.images?.[slot];
      if (!url) return;
      const img = new Image();
      img.onload = () =>
        setImages((im) => {
          const cur = im[slot];
          return cur?.kind === "file" && cur.url === url ? { ...im, [slot]: { ...cur, w: img.naturalWidth, h: img.naturalHeight } } : im;
        });
      img.src = url;
    });
  }, [src]);
  useEffect(() => {
    if (!ctx) return;
    const close = (e: Event) => {
      if (!(e.target as HTMLElement).closest?.(".img-ctx")) setCtx(null);
    };
    const onScroll = () => setCtx(null);
    document.addEventListener("click", close);
    document.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [ctx]);

  const isSeminar = cat === "세미나";
  const isOnline = type === "online";
  const num = (v: string) => parseInt(v.replace(/[^0-9]/g, "") || "0", 10);
  /* 저장되는 개강일 = 첫 번째 날짜 (모집중·마감 배지와 D-day 기준도 이 날짜) */
  const filledDates = dateRows.map((r) => r.date).filter(Boolean);
  const date = filledDates[0] ?? "";
  const sessionDays = [...new Set(filledDates.map(weekday))];
  /* 날짜를 바꾸면 요일을 첫 번째 날짜에 맞춰 자동 선택 — 요일 칸은 하나만 저장돼 첫 날짜(개강일)와 맞춘다 */
  const changeDates = (rows: DateRow[]) => {
    setDateRows(rows);
    const first = rows.find((r) => r.date)?.date;
    if (first) setDay(weekday(first));
  };
  const setRow = (i: number, change: Partial<DateRow>) => changeDates(dateRows.map((r, j) => (j === i ? { ...r, ...change } : r)));
  const optionList: PriceOption[] = options.map((o) => ({
    label: o.label.trim(),
    price: num(o.price),
    ...(num(o.listPrice) ? { listPrice: num(o.listPrice) } : {}),
    ...(o.earlyPrice.trim() ? { earlyPrice: num(o.earlyPrice), earlyUntil: o.earlyUntil } : {}),
  }));
  const priceNum = optionList.length ? Math.min(...optionList.map((o) => o.price)) : num(price);
  const tax = taxBreakdown(priceNum, taxType);
  const saleInput: ClassSale | null =
    sale && !optionList.length
      ? { price: num(sale.price), until: sale.until, ...(sale.from ? { from: sale.from } : {}), ...(sale.label.trim() ? { label: sale.label.trim() } : {}) }
      : null;
  const saleNow = saleInput && saleInput.until ? saleState({ price: priceNum, sale: saleInput }) : null;

  const changeCat = (c: ClassCategory) => {
    setCat(c);
    if (c === "온라인") setType("online");
    else if (type === "online") setType("offline");
  };

  const setPreset = (slot: "thumb" | "banner", shape: Shape) =>
    setImages((im) => ({ ...im, [slot]: { kind: "preset", bg: IMG_COLORS[shape], shape } }));
  const setDetailPreset = (len: DetailLen) =>
    setImages((im) => ({ ...im, detail: { kind: "preset", bg: DETAIL_COLORS[len], ratio: DETAIL_RATIO[len] } }));
  const removeImage = (slot: Slot) => setImages((im) => ({ ...im, [slot]: null }));

  /* 로컬 파일 선택 — 먼저 미리보기만 하고, '저장하기'를 누를 때 저장소에 올린다 */
  const loadFile = (slot: Slot, file: File | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES[file.type]) return showToast("JPG · PNG · WEBP · GIF 이미지만 올릴 수 있어요");
    if (file.size > MAX_IMAGE_BYTES) return showToast("이미지는 10MB 이하로 올려주세요");
    const url = URL.createObjectURL(file);
    objectUrls.current.push(url);
    const img = new Image();
    img.onload = () => setImages((im) => ({ ...im, [slot]: { kind: "file", url, w: img.naturalWidth, h: img.naturalHeight, file } }));
    img.src = url;
  };

  const openCtx = (e: React.MouseEvent, slot: Slot) => {
    e.preventDefault();
    if (!images[slot]) return; // 업로드된 이미지가 있을 때만 우클릭 메뉴 제공
    setCtx({ slot, x: Math.min(e.clientX, window.innerWidth - 240), y: Math.min(e.clientY, window.innerHeight - 300) });
  };

  const validate = () => {
    if (!name.trim()) return "클래스명을 입력해주세요";
    if (type === "offline" && !date) return "수업 날짜를 입력해주세요";
    if (type === "offline" && new Set(filledDates).size !== filledDates.length) return "같은 수업 날짜가 두 번 들어가 있어요";
    if (isSeminar && !seminarPlace.trim()) return "세미나 장소를 입력해주세요";
    if (optionList.length) {
      if (optionList.some((o) => !o.label)) return "가격 옵션 이름을 입력해주세요 (예: 4회)";
      if (optionList.some((o) => !o.price && !isSeminar)) return "가격 옵션 금액을 입력해주세요";
      if (optionList.some((o) => o.earlyPrice != null && !o.earlyUntil)) return "얼리버드 마감일을 입력해주세요";
    } else if (!priceNum && !isSeminar) return "가격을 입력해주세요";
    if (saleInput) {
      if (!sale!.price.trim()) return "할인가를 입력해주세요";
      if (saleInput.price >= priceNum) return "할인가는 정가보다 작아야 해요";
      if (!saleInput.until) return "기간 할인 마감일을 입력해주세요";
      if (saleInput.from && saleInput.from > saleInput.until) return "기간 할인 마감일이 시작일보다 빨라요";
    }
    return null;
  };
  const input = (draft: boolean): ClassInput => ({
    name, cat, opType: type, step,
    date: type === "offline" && date ? date : null,
    // 날짜 순으로 저장 (첫 날짜 = 개강일). 'pick' 은 날짜별 정원, 비우면 기본 정원
    sessions: type === "offline"
      ? dateRows
          .filter((r) => r.date)
          .map((r) => ({ date: r.date, capacity: dateMode === "pick" && r.cap ? num(r.cap) || null : null }))
          .sort((a, b) => a.date.localeCompare(b.date))
      : [],
    dateMode,
    day: type === "online" ? null : day,
    time: type === "online" ? null : `${timeFrom}~${timeTo}`,
    capacity: type === "online" ? null : capacity,
    place: isSeminar ? seminarPlace.trim() : place,
    months: type === "online" ? months : null,
    price: priceNum || (isSeminar ? 0 : null),
    options: optionList,
    sale: saleInput,
    saleStatus,
    taxType, summary,
    checklist: forWhom.split("\n"),
    prep, draft,
  });

  /* 공개 중인 클래스의 임시저장은 사이트에 반영되면 안 돼서 이 브라우저에만 보관한다 */
  const FORM_FIELDS = { name, cat, type, step, dateRows, dateMode, day, timeFrom, timeTo, capacity, place, seminarPlace, months, price, options, sale, saleStatus, taxType, summary, forWhom, prep };
  const restoreSetters: Record<string, (v: never) => void> = {
    name: setName, cat: setCat, type: setType, step: setStep, day: setDay, timeFrom: setTimeFrom, timeTo: setTimeTo,
    // 12.08 이전 임시저장은 date 한 칸 → 첫 줄로
    date: (v: string) => setDateRows([{ date: v ?? "", cap: "" }]), dateRows: setDateRows, dateMode: setDateMode,
    capacity: setCapacity, place: setPlace, seminarPlace: setSeminarPlace, months: setMonths, price: setPrice, options: setOptions, sale: setSale, saleStatus: setSaleStatus, taxType: setTaxType,
    summary: setSummary, forWhom: setForWhom, prep: setPrep,
  };
  /* localStorage 는 하이드레이션 뒤에만 읽을 수 있어 effect 안에서 복원한다 */
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (mode !== "basic" || !classId || src?.draft) return;
    try {
      const raw = localStorage.getItem(draftKey(classId));
      if (!raw) return;
      const { at, fields } = JSON.parse(raw) as { at: string; fields: Record<string, never> };
      Object.entries(fields).forEach(([k, v]) => restoreSetters[k]?.(v));
      setSavedAt(at);
      showToast("임시저장한 내용을 불러왔어요 · 저장하기를 눌러야 사이트에 반영돼요");
    } catch {
      /* 저장공간을 못 쓰는 브라우저면 그냥 넘어간다 */
    }
    // 처음 한 번만 불러온다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const stamp = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  const saveContent = async (id: number) => {
    const next: Record<Slot, string | null> = { thumb: null, banner: null, detail: null };
    for (const slot of ["thumb", "banner", "detail"] as Slot[]) {
      const img = images[slot];
      if (img?.kind !== "file") continue; // 샘플·빈칸은 저장하지 않는다
      next[slot] = img.file ? await uploadImage(id, slot, img.file) : img.url;
    }
    await api(`/api/admin/classes/${id}/content`, "PUT", htmlDirty ? { ...next, detailHtml } : next);
    setHtmlDirty(false);
    setImages((im) => {
      const out = { ...im };
      (["thumb", "banner", "detail"] as Slot[]).forEach((s) => {
        const cur = out[s];
        if (cur?.kind === "file" && next[s]) out[s] = { ...cur, url: next[s]!, file: undefined };
      });
      return out;
    });
  };

  /* 상세 본문에 넣을 사진 1장 — 고르자마자 저장소에 올린다 */
  const pickDetailImage = () =>
    new Promise<string | null>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = Object.keys(IMAGE_TYPES).join(",");
      input.onchange = async () => {
        const f = input.files?.[0];
        if (!f) return resolve(null);
        if (!IMAGE_TYPES[f.type] || f.size > MAX_IMAGE_BYTES) {
          showToast("JPG · PNG · WEBP · GIF 10MB 이하 이미지만 올릴 수 있어요");
          return resolve(null);
        }
        try {
          resolve(await uploadImage(classId!, "detail", f));
        } catch (e) {
          showToast((e as Error).message);
          resolve(null);
        }
      };
      input.click();
    });

  const save = async () => {
    const err = mode === "basic" ? validate() : null;
    if (err) {
      showToast(err);
      return;
    }
    setBusy(true);
    try {
      if (mode === "content") {
        await saveContent(classId!);
        showToast("저장했어요 · 사이트에 바로 반영돼요");
      } else if (classId) {
        await api(`/api/admin/classes/${classId}`, "PUT", input(false));
        try { localStorage.removeItem(draftKey(classId)); } catch {}
        setSavedAt(null);
        showToast("저장했어요 · 사이트에 바로 반영돼요");
        router.refresh();
      } else {
        const { id } = await api<{ id: number }>("/api/admin/classes", "POST", input(false));
        showToast("등록했어요 · 이어서 이미지를 올려주세요");
        router.replace(ROUTES.adminClassContent(id));
      }
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const tempSave = async () => {
    if (!name.trim()) return showToast("클래스명을 입력해주세요");
    setBusy(true);
    try {
      if (!classId) {
        // 새 클래스 — 고객 화면에 안 보이는 임시저장 클래스로 만들어 두고 편집 화면으로 이동
        const { id } = await api<{ id: number }>("/api/admin/classes", "POST", input(true));
        showToast("임시저장했어요 · 저장하기를 누르기 전까지 사이트에 안 보여요");
        router.replace(ROUTES.adminEditClass(id));
      } else if (src?.draft) {
        await api(`/api/admin/classes/${classId}`, "PUT", input(true));
        setSavedAt(stamp());
        showToast("임시저장했어요");
      } else {
        localStorage.setItem(draftKey(classId), JSON.stringify({ at: stamp(), fields: FORM_FIELDS }));
        setSavedAt(stamp());
        showToast("임시저장했어요 · 이 브라우저에만 보관돼요");
      }
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const fileInput = (slot: Slot) => (
    <input ref={fileInputs[slot]} type="file" accept="image/*" hidden onChange={(e) => { loadFile(slot, e.target.files?.[0]); e.target.value = ""; }} />
  );
  const dropzone = (slot: Slot) => (
    <button
      type="button"
      className="dropzone"
      onClick={() => fileInputs[slot].current?.click()}
      onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("drag"); }}
      onDragLeave={(e) => e.currentTarget.classList.remove("drag")}
      onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove("drag"); loadFile(slot, e.dataTransfer.files[0]); }}
    >
      클릭하거나 이미지를 끌어다 놓아 업로드
    </button>
  );

  const thumbWarn = images.thumb && shapeOf(images.thumb) !== TARGET_SHAPE.thumb;
  const bannerWarn = images.banner && !bannerRatioOk(images.banner);
  const detailImg = images.detail;
  const detailStyle: React.CSSProperties =
    detailImg?.kind === "file" ? { ...imgStyle(detailImg), aspectRatio: `${detailImg.w}/${detailImg.h}` } : imgStyle(detailImg);
  const displayName = name || "클래스명";
  const displayPrice = isSeminar && !priceNum ? "무료" : `${priceNum.toLocaleString("ko-KR")}원`;

  return (
    <>
      <div className="subbar">
        <div className="subbar-inner">
          <p className="crumb">
            <Link href={ROUTES.adminClasses}>클래스 관리</Link> /{" "}
            <b>{src ? (mode === "content" ? `${src.name} · 콘텐츠 관리` : `${src.name} 편집`) : "새 클래스 등록"}</b>
          </p>
          {savedAt && <span className="draft">임시저장됨 {savedAt}</span>}
        </div>
      </div>

      <div className="form-wrap">
        {mode === "basic" ? (
          <div className="page-head">
            <h1>클래스 기본 정보 입력</h1>
            <p>정원과 개강일만 정확히 입력하면 사이트 노출 상태는 자동으로 관리돼요.</p>
          </div>
        ) : (
          <div className="page-head">
            <h1>클래스 콘텐츠 관리</h1>
            <p>카드 썸네일, 상단 배너, 상세페이지 본문 이미지를 올리고 실제 화면 미리보기로 확인해요.</p>
          </div>
        )}

        {tab === "basic" && (
          <div>
            <div className="card">
              <h2>분류</h2>
              <p className="desc">분류를 먼저 고르면 그에 맞는 입력 칸만 아래 나타나요.</p>
              <div className="field">
                <label htmlFor="cf-name">클래스명 <span className="req">*</span></label>
                <input id="cf-name" type="text" value={name} placeholder="예) 디자이너의 정석 레벨 2" onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="field">
                <span className="lbl">분류 <span className="req">*</span></span>
                <div className="seg cat">
                  {CATS.map((c) => (
                    <button key={c.key} type="button" className={cat === c.key ? "on" : undefined} onClick={() => changeCat(c.key)}>{c.label}</button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span className="lbl">운영 유형 <span className="req">*</span></span>
                <div className="seg">
                  {TYPES.map((t) => (
                    <button key={t.key} type="button" className={type === t.key ? "on" : undefined} onClick={() => setType(t.key)}>{t.label}</button>
                  ))}
                </div>
              </div>
            </div>

            <div className="condbox mint">
              <p className="cb-label">메인 페이지 성장 로드맵 연결</p>
              <div className="field" style={{ marginBottom: 12 }}>
                <span className="lbl">이 강의가 속하는 단계</span>
                {/* 12.08: 로드맵을 꺼 둬도 단계는 저장된다 (디자인 모드 "이 페이지에 보이기") */}
                {!listRoadOn && <p className="hint" style={{ margin: "0 0 8px" }}>지금 클래스 페이지에서는 로드맵이 꺼져 있어요. 단계는 저장되고, 켜면 반영돼요.</p>}
                <div className="seg">
                  <button type="button" className={step === null ? "on" : undefined} onClick={() => setStep(null)}>해당 없음</button>
                  {([1, 2, 3, 4] as RoadmapStep[]).map((s) => (
                    <button key={s} type="button" className={step === s ? "on" : undefined} onClick={() => setStep(s)}>{stepLabel(s)}</button>
                  ))}
                </div>
              </div>
              {step ? (
                <p className="cb-note small">
                  ✓ 저장하면 메인 페이지 로드맵 <b>{stepLabel(step)}</b> 단계 카드에 이 강의가 자동으로 추가돼요. 레벨 교육이면 메인 강의로, 그 외 강의면 아래 &ldquo;함께 듣는 강의&rdquo; 칩으로 붙어요.
                </p>
              ) : (
                <p className="hint" style={{ margin: 0 }}>체계적 성장 코스에 해당하지 않는 단독 강의(세미나 등)는 &ldquo;해당 없음&rdquo;으로 두면 로드맵에는 안 뜨고 클래스 목록에만 노출돼요.</p>
              )}
            </div>

            {!isOnline && (
              <div className="card">
                <h2>일정 · 정원</h2>
                <p className="desc">이 두 값이 사이트의 모집중·마감 배지를 자동으로 결정해요.</p>
                {type !== "waitlist" && (
                  <div className="field">
                    <span className="lbl">수업 날짜 <span className="req">*</span> <span className="lbl-sub">여러 개 넣을 수 있어요 · 첫 번째 날짜가 개강일이에요</span></span>
                    <div className="seg date-mode">
                      {DATE_MODES.map((m) => (
                        <button key={m.key} type="button" className={dateMode === m.key ? "on" : undefined} onClick={() => setDateMode(m.key)}>{m.label}</button>
                      ))}
                    </div>
                    <p className="hint date-mode-hint">{DATE_MODES.find((m) => m.key === dateMode)!.hint}</p>
                    <div className={`dates${dateMode === "all" ? " all" : ""}`}>
                      {dateRows.map((r, i) => (
                        <div key={i} className="date-row">
                          {dateMode === "all" && <span className="no">{i + 1}회차</span>}
                          <input
                            id={i === 0 ? "cf-date" : undefined}
                            type="date"
                            aria-label={`수업 날짜 ${i + 1}`}
                            value={r.date}
                            onChange={(e) => setRow(i, { date: e.target.value })}
                          />
                          {dateMode === "pick" && (
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`수업 날짜 ${i + 1} 정원`}
                              placeholder="정원 (비우면 기본 정원)"
                              value={r.cap}
                              onChange={(e) => setRow(i, { cap: e.target.value.replace(/[^0-9]/g, "") })}
                            />
                          )}
                          <button
                            type="button"
                            className="date-del"
                            aria-label="날짜 삭제"
                            disabled={dateRows.length === 1}
                            onClick={() => changeDates(dateRows.filter((_, j) => j !== i))}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <button type="button" className="date-add" onClick={() => setDateRows([...dateRows, { date: "", cap: "" }])}>+ 날짜 추가</button>
                    {dateRows.length > 1 && (
                      <div className="date-note">
                        {filledDates.length > 1 && (
                          <p>
                            고객 화면에는 <b>{sessionDatesLabel([...filledDates].sort(), dateMode)}</b>처럼 보여요.
                            {dateMode === "pick" ? " 신청할 때 날짜를 고르고, 날짜마다 정원이 차면 그 날짜만 마감돼요." : " 정원은 강의 하나로 세요."}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <div className="row2">
                  <div className="field">
                    <label htmlFor="cf-day">요일 <span className="req">*</span></label>
                    <select id="cf-day" value={day} onChange={(e) => setDay(e.target.value)}>
                      {DAYS.map((d) => <option key={d} value={d}>{d}요일</option>)}
                    </select>
                    {type !== "waitlist" && dateMode === "all" && sessionDays.length > 1 && (
                      <p className="hint">회차 요일: {sessionDays.join("·")} · 요일은 첫 번째 날짜 기준 하나만 저장돼요</p>
                    )}
                  </div>
                  <div className="field">
                    <span className="lbl">수업 시간 <span className="req">*</span></span>
                    <div className="time-range">
                      <input type="time" aria-label="시작 시간" value={timeFrom} onChange={(e) => setTimeFrom(e.target.value)} />
                      <span>~</span>
                      <input type="time" aria-label="종료 시간" value={timeTo} onChange={(e) => setTimeTo(e.target.value)} />
                    </div>
                  </div>
                </div>
                <div className="row2" style={{ marginBottom: 0 }}>
                  <div className="field">
                    <span className="lbl">{type !== "waitlist" && dateMode === "pick" && dateRows.length > 1 ? "기본 정원" : "정원"} <span className="req">*</span></span>
                    <div className="stepper-inline">
                      <button type="button" aria-label="정원 줄이기" onClick={() => setCapacity((v) => Math.max(1, v - 1))}>−</button>
                      <span className="val">{capacity}</span>
                      <button type="button" aria-label="정원 늘리기" onClick={() => setCapacity((v) => v + 1)}>+</button>
                      <span className="hint" style={{ margin: 0 }}>명</span>
                    </div>
                    {type !== "waitlist" && dateMode === "pick" && dateRows.length > 1 && <p className="hint">날짜마다 다르면 위 날짜 줄에 따로 적어요.</p>}
                  </div>
                  {!isSeminar && (
                    <div className="field">
                      <label htmlFor="cf-place">장소 <span className="req">*</span></label>
                      <select id="cf-place" value={place} onChange={(e) => setPlace(e.target.value)}>
                        <option>강남 본원</option>
                        <option>비주얼살롱 서면전포점</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}

            {isSeminar && (
              <div className="condbox">
                <p className="cb-label">세미나 전용 입력</p>
                <div className="field">
                  <label htmlFor="cf-splace">장소 <span className="req">*</span></label>
                  <input id="cf-splace" type="text" value={seminarPlace} placeholder="예) 코엑스 컨퍼런스룸 B" onChange={(e) => setSeminarPlace(e.target.value)} />
                  <div className="chiprow">
                    <span className="hint" style={{ margin: 0 }}>최근 사용한 장소</span>
                    {["코엑스 컨퍼런스룸 B", "강남 aT센터 3층"].map((p) => (
                      <button key={p} type="button" className="chip-suggest" onClick={() => setSeminarPlace(p)}>{p}</button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span className="lbl">대표 이미지 (배너)</span>
                  {classId ? (
                    <Link className="upload" href={ROUTES.adminClassContent(classId)}>콘텐츠 관리에서 업로드 · 권장 1600×800px</Link>
                  ) : (
                    <p className="hint" style={{ margin: 0 }}>저장한 뒤 대시보드의 &lsquo;콘텐츠 관리&rsquo;에서 업로드해요 · 권장 1600×800px</p>
                  )}
                </div>
              </div>
            )}

            {type === "waitlist" && (
              <div className="condbox">
                <p className="cb-label">개설 대기 안내</p>
                <p className="cb-note">개강일 없이 등록돼요. 신청자는 &ldquo;개설 알림 신청&rdquo; 버튼을 누르고, 인원이 쌓이면 대시보드에서 확인할 수 있어요. 일정이 정해지면 운영유형을 &lsquo;기수제&rsquo;로 바꿔주세요.</p>
              </div>
            )}

            {isOnline && (
              <div className="condbox">
                <p className="cb-label">온라인 강의 전용 입력</p>
                <div className="field">
                  <label htmlFor="cf-months">수강 기간 <span className="req">*</span></label>
                  <div className="months">
                    <input id="cf-months" type="number" min={1} value={months} onChange={(e) => setMonths(Number(e.target.value))} />
                    <span className="hint" style={{ margin: 0, whiteSpace: "nowrap" }}>개월</span>
                  </div>
                </div>
              </div>
            )}

            <div className="card">
              <h2>가격 · 소개</h2>
              <div className="field">
                <span className="lbl">판매 상태</span>
                <div className="seg">
                  {(
                    [
                      ["on", "판매중"],
                      ["soldout", "품절"],
                      ["hidden", "숨김"],
                    ] as const
                  ).map(([v, l]) => (
                    <button key={v} type="button" className={saleStatus === v ? "on" : undefined} onClick={() => setSaleStatus(v)}>{l}</button>
                  ))}
                </div>
                <p className="hint">
                  {saleStatus === "soldout"
                    ? "사이트에는 보이지만 '모집 마감'으로 표시되고 신청할 수 없어요."
                    : saleStatus === "hidden"
                      ? "고객 화면(목록·상세)에서 빠져요. 관리자 화면에서만 보여요."
                      : "정원이 차면 자동으로 마감돼요."}
                </p>
              </div>
              <div className="field">
                <label htmlFor="cf-price">가격 <span className="req">*</span></label>
                {options.length === 0 ? (
                  <input
                    id="cf-price"
                    type="text"
                    inputMode="numeric"
                    value={price}
                    placeholder="예) 1,200,000"
                    onChange={(e) => setPrice(fmtWon(e.target.value))}
                  />
                ) : (
                  options.map((o, i) => (
                    <div key={i} className="option-box">
                      <div className="option-row">
                        <input type="text" aria-label={`옵션 ${i + 1} 이름`} placeholder="옵션 이름 (예: 4회)" value={o.label} onChange={(e) => setOpt(i, { label: e.target.value })} />
                        <input type="text" inputMode="numeric" aria-label={`옵션 ${i + 1} 판매가`} placeholder="판매가 (예: 350,000)" value={o.price} onChange={(e) => setOpt(i, { price: fmtWon(e.target.value) })} />
                        <button type="button" className="option-del" aria-label="옵션 삭제" onClick={() => setOptions(options.filter((_, j) => j !== i))}>삭제</button>
                      </div>
                      <div className="option-row sub">
                        <input type="text" inputMode="numeric" aria-label={`옵션 ${i + 1} 정가`} placeholder="정가 (선택 · 할인 표시)" value={o.listPrice} onChange={(e) => setOpt(i, { listPrice: fmtWon(e.target.value) })} />
                        <input type="text" inputMode="numeric" aria-label={`옵션 ${i + 1} 얼리버드 가격`} placeholder="얼리버드가 (선택)" value={o.earlyPrice} onChange={(e) => setOpt(i, { earlyPrice: fmtWon(e.target.value) })} />
                        <input type="date" aria-label={`옵션 ${i + 1} 얼리버드 마감일`} title="얼리버드 마감일 (그날까지)" value={o.earlyUntil} onChange={(e) => setOpt(i, { earlyUntil: e.target.value })} />
                      </div>
                    </div>
                  ))
                )}
                {options.length === 0 && sale && (
                  <div className="option-box sale-box">
                    <p className="sale-title">기간 할인</p>
                    <div className="option-row">
                      <input type="text" inputMode="numeric" aria-label="할인가" placeholder="할인가 (예: 120,000)" value={sale.price} onChange={(e) => setSaleField({ price: fmtWon(e.target.value) })} />
                      <input type="text" aria-label="표시 문구" maxLength={20} placeholder="표시 문구 (선택 · 예: 12월 특가)" value={sale.label} onChange={(e) => setSaleField({ label: e.target.value })} />
                      <button type="button" className="option-del" onClick={() => setSale(null)}>할인 빼기</button>
                    </div>
                    <div className="option-row sale-dates">
                      <label>
                        <span>시작일 <em>비우면 바로</em></span>
                        <input type="date" value={sale.from} onChange={(e) => setSaleField({ from: e.target.value })} />
                      </label>
                      <label>
                        <span>마감일 <em>그날 포함</em></span>
                        <input type="date" value={sale.until} onChange={(e) => setSaleField({ until: e.target.value })} />
                      </label>
                    </div>
                    {saleInput && saleInput.price > 0 && saleInput.price < priceNum && (
                      <p className="hint">
                        정가 {won(priceNum)} → <b style={{ color: "var(--ink)" }}>{won(saleInput.price)} ({discountPct(priceNum, saleInput.price)}% 할인)</b>
                        {saleInput.until && <> · {saleInput.from ? `${mmdd(saleInput.from)}부터 ` : ""}{mmdd(saleInput.until)}까지(한국 시간) 이 가격으로 결제돼요. 마감 다음 날 자동으로 정가로 돌아가요.</>}
                      </p>
                    )}
                    {saleNow && (
                      <p className={`sale-state ${saleNow}`}>
                        {saleNow === "on"
                          ? `지금 적용 중 · ${saleDday({ sale: saleInput! })}`
                          : saleNow === "pre"
                            ? `예정 · ${mmdd(saleInput!.from!)}에 시작해요`
                            : "이미 끝난 할인이에요 · 지금은 정가로 판매돼요"}
                      </p>
                    )}
                  </div>
                )}
                <div className="price-adds">
                  <button
                    type="button"
                    className="option-add"
                    onClick={() => setOptions(options.length ? [...options, emptyOption()] : [{ ...emptyOption(), price }, emptyOption()])}
                  >
                    + 가격 옵션 {options.length ? "추가" : "나누기 (예: 4회 / 10회)"}
                  </button>
                  {options.length === 0 && !sale && (
                    <button type="button" className="option-add" onClick={() => setSale({ price: "", from: "", until: "", label: "" })}>
                      + 기간 할인 (예: 12월 한 달 특가)
                    </button>
                  )}
                </div>
                <p className="hint">
                  {options.length
                    ? `고객이 신청할 때 옵션 하나를 골라 결제해요. 정가를 넣으면 취소선과 할인율이, 얼리버드는 마감일(그날 포함)까지만 그 가격으로 결제돼요.${sale ? " 옵션 클래스는 기간 할인 대신 옵션별 얼리버드를 써요." : ""}`
                    : "숫자만 입력하면 자동으로 “원”이 붙어요. 입력한 가격은 소비자가 결제하는 최종 금액(과세 시 부가세 포함가) 기준이에요."}
                </p>
              </div>
              <div className="field">
                <span className="lbl">과세 구분 <span className="req">*</span></span>
                <div className="seg">
                  <button type="button" className={taxType === "taxable" ? "on" : undefined} onClick={() => setTaxType("taxable")}>과세 (부가세 별도)</button>
                  <button type="button" className={taxType === "exempt" ? "on" : undefined} onClick={() => setTaxType("exempt")}>면세</button>
                </div>
                {priceNum > 0 && (
                  <p className="hint" style={{ marginTop: 9 }}>
                    {taxType === "taxable" ? (
                      <>공급가액 {tax.supply.toLocaleString()}원 + 부가세 {tax.vat.toLocaleString()}원 = <b style={{ color: "var(--ink)" }}>{priceNum.toLocaleString()}원</b> · 결제·영수증에 부가세가 표시돼요.</>
                    ) : (
                      <>부가세 없음 · <b style={{ color: "var(--ink)" }}>{priceNum.toLocaleString()}원</b> 전액 면세로 처리돼요. (면세 대상 교육 서비스인지 먼저 확인해주세요)</>
                    )}
                  </p>
                )}
              </div>
              <div className="field">
                <div className="charcount">
                  <label htmlFor="cf-summary">요약 소개 <span className="lbl-sub">상세페이지 위쪽에 보여요 · {SUMMARY_MAX}자까지</span></label>
                  <span className="cc-n">{summary.length}/{SUMMARY_MAX}</span>
                </div>
                <textarea
                  id="cf-summary"
                  maxLength={SUMMARY_MAX}
                  rows={3}
                  placeholder={`강의를 짧게 소개해요 (최대 ${SUMMARY_MAX}자)`}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {tab === "content" && (
          <div className="split">
            <div>
              <div className="card">
                <h2>이미지</h2>
                <p className="desc">업로드하면 오른쪽 미리보기에 바로 반영돼요. 실제 사이트에 노출하려면 하단 저장하기를 눌러주세요.</p>

                <div className="upload-block">
                  <div className="upload-block-head">
                    <h3>썸네일 (목록 카드용)</h3>
                    <span className="ratio-hint"><span className="ratio-box" style={{ width: 14, height: 14 }} />정사각형 · 800×800px</span>
                  </div>
                  {fileInput("thumb")}
                  {dropzone("thumb")}
                  <div className="preset-row">
                    {(["square", "wide", "tall"] as Shape[]).map((s) => (
                      <button key={s} type="button" className="preset-btn" onClick={() => setPreset("thumb", s)}>{SHAPE_LABEL[s]} 샘플</button>
                    ))}
                  </div>
                  {thumbWarn && <div className="warn-msg">⚠️ 정사각형이 아니에요. 카드에서 위·아래(또는 좌·우)가 잘려 보일 수 있어요.</div>}
                </div>

                <div className="upload-block">
                  <div className="upload-block-head">
                    <h3>대표 배너 (상세페이지 상단)</h3>
                    <span className="ratio-hint"><span className="ratio-box" style={{ width: 20, height: 11 }} />가로형 · 1600×800px</span>
                  </div>
                  {fileInput("banner")}
                  {dropzone("banner")}
                  <div className="preset-row">
                    {(["wide", "square", "tall"] as Shape[]).map((s) => (
                      <button key={s} type="button" className="preset-btn" onClick={() => setPreset("banner", s)}>{SHAPE_LABEL[s]} 샘플</button>
                    ))}
                  </div>
                  {bannerWarn && <div className="warn-msg">⚠️ 권장 비율(2:1)과 달라요. 클래스명 텍스트가 겹치는 부분이 잘릴 수 있어요. 오른쪽 가이드선을 확인해보세요.</div>}
                </div>
              </div>

              <div className="card">
                <h2>상세페이지 본문</h2>
                <div className="upload-block">
                  <div className="upload-block-head">
                    <h3>상세 본문 (글 · 사진)</h3>
                    {htmlDirty && <span className="ratio-hint">고친 내용 있음 · 저장하기를 눌러주세요</span>}
                  </div>
                  <p className="desc" style={{ margin: "-4px 0 11px" }}>
                    아임웹에서 옮겨 온 상세페이지가 여기 있어요. 아래 &lsquo;상세 이미지&rsquo;를 올리면 이 본문 대신 그 이미지가 보여요.
                  </p>
                  <DetailHtmlEditor
                    initial={detailHtml}
                    onChange={(h) => {
                      setDetailHtml(h);
                      setHtmlDirty(true);
                    }}
                    onPickImage={pickDetailImage}
                  />
                </div>
                <div className="upload-block">
                  <div className="upload-block-head">
                    <h3>상세 이미지 (본문용)</h3>
                    <span className="ratio-hint"><span className="ratio-box" style={{ width: 10, height: 22 }} />세로형 · 가로 1200px · 길이 제한 없음</span>
                  </div>
                  <p className="desc" style={{ margin: "-4px 0 11px" }}>보통 매우 긴 세로 이미지예요. 업로드한 길이 그대로 상세페이지에 노출돼요 — 미리보기도 잘리지 않고 끝까지 보여드려요.</p>
                  {fileInput("detail")}
                  {dropzone("detail")}
                  <div className="preset-row">
                    {(["short", "medium", "long"] as DetailLen[]).map((l) => (
                      <button key={l} type="button" className="preset-btn" onClick={() => setDetailPreset(l)}>{{ short: "짧은", medium: "보통 길이", long: "긴" }[l]} 샘플</button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="cf-whom">이런 분께 필요합니다</label>
                  <textarea id="cf-whom" placeholder={"예) 컬러 시술 후 결과가 매번 다른 분\n손상모 진단이 어려운 분"} value={forWhom} onChange={(e) => setForWhom(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="cf-prep">준비물 · 유의사항</label>
                  <textarea id="cf-prep" placeholder="예) 가위, 클립, 필기구" value={prep} onChange={(e) => setPrep(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="preview-panel">
              <div className="preview-head">
                <div className="dev-tabs">
                  <button type="button" className={`dev-tab${device === "pc" ? " on" : ""}`} onClick={() => setDevice("pc")}>PC</button>
                  <button type="button" className={`dev-tab${device === "mobile" ? " on" : ""}`} onClick={() => setDevice("mobile")}>모바일</button>
                </div>
                <label className="guide-toggle"><input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} />가이드선 보기</label>
              </div>

              <div className="preview-stage">
                <div className="pv-thumb-wrap">
                  <p className="pv-label">목록 카드 미리보기</p>
                  <div className="pv-card">
                    <div className={`pv-img pv-thumb-img${images.thumb ? " has-img" : ""}`} style={imgStyle(images.thumb)} onContextMenu={(e) => openCtx(e, "thumb")}>
                      {!images.thumb && <span>썸네일 없음</span>}
                      {guide && <div className="safezone" style={{ inset: "6%" }}><span className="sz-label">카드 노출 영역</span></div>}
                    </div>
                    <div className="pv-card-body">
                      <p className="t">{displayName}</p>
                      <p className="p">{displayPrice}</p>
                    </div>
                  </div>
                </div>

                <div className={device === "mobile" ? "mobile" : undefined}>
                  <p className="pv-label">상세페이지 상단 미리보기</p>
                  <div className={`pv-img pv-banner-img${images.banner ? " has-img" : ""}`} style={imgStyle(images.banner)} onContextMenu={(e) => openCtx(e, "banner")}>
                    {!images.banner && <span>배너 없음</span>}
                    {guide && (
                      <div className="safezone" style={device === "mobile" ? { left: "6%", right: "6%", bottom: "6%", height: "30%" } : { left: "4%", right: "35%", bottom: "8%", height: "38%" }}>
                        <span className="sz-label">텍스트 겹치는 영역</span>
                      </div>
                    )}
                    <div className="pv-banner-title">{displayName}</div>
                  </div>
                </div>

                {detailImg && (
                  <div className="pv-detail-wrap">
                    <p className="pv-label">상세페이지 본문 미리보기 <span className="pv-label-sub">(실제 업로드 길이 그대로 · 잘리지 않아요)</span></p>
                    <div className="pv-img pv-detail-img has-img" style={detailStyle} onContextMenu={(e) => openCtx(e, "detail")} />
                  </div>
                )}
              </div>
              <p className="hint" style={{ marginTop: 12 }}>미리보기는 실시간 반영이고, 실제 사이트 노출은 저장하기를 눌러야 적용돼요. 이미지를 우클릭하면 바로 교체할 수 있어요.</p>
            </div>
          </div>
        )}
      </div>

      {ctx && (
        <div className="img-ctx" style={{ left: ctx.x, top: ctx.y }} role="menu">
          <p className="ctx-label">{{ thumb: "썸네일", banner: "대표 배너", detail: "상세 이미지" }[ctx.slot]} 교체</p>
          {ctx.slot === "detail"
            ? (["short", "medium", "long"] as DetailLen[]).map((l) => (
                <button key={l} type="button" role="menuitem" onClick={() => { setDetailPreset(l); setCtx(null); showToast("상세 이미지를 교체했어요"); }}>
                  <span className="ctx-swatch" style={{ background: DETAIL_COLORS[l] }} />{DETAIL_LABEL[l]}
                </button>
              ))
            : (["square", "wide", "tall"] as Shape[]).map((s) => (
                <button key={s} type="button" role="menuitem" onClick={() => { setPreset(ctx.slot as "thumb" | "banner", s); setCtx(null); showToast("이미지를 교체했어요"); }}>
                  <span className="ctx-swatch" style={{ background: IMG_COLORS[s] }} />{SHAPE_LABEL[s]} 샘플로 교체
                </button>
              ))}
          <hr />
          <button type="button" role="menuitem" onClick={() => { fileInputs[ctx.slot].current?.click(); setCtx(null); }}>내 PC에서 파일 선택…</button>
          <button type="button" role="menuitem" className="danger" onClick={() => { removeImage(ctx.slot); setCtx(null); showToast("이미지를 삭제했어요"); }}>이미지 삭제</button>
        </div>
      )}

      <div className="footerbar">
        <div className="footerbar-inner">
          <div className="btn-group">
            {mode === "basic" && <button type="button" className="btn btn-ghost" onClick={tempSave} disabled={busy}>임시저장</button>}
            {mode === "content" && src && (
              <Link className="btn btn-outline" href={ROUTES.classDetail(src.slug)} target="_blank">미리보기 ↗</Link>
            )}
          </div>
          <div className="btn-group">
            <button type="button" className="btn btn-ghost" onClick={() => router.push(ROUTES.adminClasses)}>취소</button>
            <button type="button" className="btn btn-mint" onClick={save} disabled={busy}>{busy ? "저장 중…" : src?.draft && mode === "basic" ? "저장하고 공개하기" : "저장하기"}</button>
          </div>
        </div>
      </div>
      {toast}
    </>
  );
}
