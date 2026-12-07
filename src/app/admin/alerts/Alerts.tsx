"use client";

import { useState } from "react";
import { downloadCsv } from "@/lib/csv";
import { formatPhone } from "@/lib/format";
import type { AlertGroup } from "@/lib/adminOps";

export default function Alerts({ initial }: { initial: AlertGroup[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const total = initial.reduce((s, g) => s + g.people.length, 0);

  const exportCsv = () =>
    downloadCsv(
      "개설알림신청",
      ["강의", "이름", "연락처", "신청일", "알림 발송"],
      initial.flatMap((g) => g.people.map((p) => [g.className, p.name, formatPhone(p.phone), p.requestedAt, p.notifiedAt ? `보냄 (${p.notifiedAt})` : "대기"])),
    );

  return (
    <div className="wrap ops">
      <header className="ops-head">
        <p className="ops-eyebrow">수강 운영</p>
        <h1>개설 알림</h1>
        <p className="ops-lead">“열리면 알려주세요” 신청이 들어온 강의예요. 일정이 정해지면 카카오톡으로 한 번에 알려요. 안내 내용은 강의마다 달라서 강의 등록의 “수강 안내”에 적은 내용이 나가요.</p>
      </header>

      <div className="toolbar">
        <div className="sub">총 {total}명이 신청했어요</div>
        <button className="btn btn-ghost" type="button" onClick={exportCsv} disabled={total === 0}>엑셀(CSV)로 내보내기</button>
      </div>
      {initial.some((g) => g.notified < g.people.length) && (
        <p className="note"><b>알림 보내기</b>는 아직 누를 수 없어요 — 카카오톡 발송은 백엔드 연결 후 사용할 수 있어요.</p>
      )}

      <div className="card">
        <div className="rows">
          {initial.length === 0 ? (
            <div className="empty"><b>개설 알림 신청이 없어요</b>고객이 “열리면 알려주세요”를 누르면 여기에 모여요.</div>
          ) : (
            initial.map((g) => {
              const isOpen = open === g.classId;
              const allSent = g.notified === g.people.length;
              return (
                <div key={g.classId} className="row al">
                  <div>
                    <div className="nm">{g.className}</div>
                    <div className="sub">알림을 신청한 사람{g.classDate ? ` · 일정 ${g.classDate.replace(/-/g, ".")}` : " · 일정 미정"}</div>
                  </div>
                  <div className="nm">{g.people.length}명</div>
                  <div className="act">
                    <button className="btn btn-ghost sm" type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : g.classId)}>
                      {isOpen ? "접기" : "신청자 보기"}
                    </button>
                    {allSent ? (
                      <span className="chip mint">알림 보냄</span>
                    ) : (
                      <>
                        {g.notified > 0 && <span className="chip mint">{g.notified}명 보냄</span>}
                        <button className="btn btn-mint sm" type="button" disabled>알림 보내기</button>
                      </>
                    )}
                  </div>
                  {isOpen && (
                    <div className="detail-panel">
                      <div className="rows">
                        {g.people.map((p, i) => (
                          <div key={`${p.phone}-${i}`} className="row">
                            <div className="nm">{p.name || "(이름 없음)"}</div>
                            <div className="sub">{formatPhone(p.phone)}</div>
                            <div className="sub">{p.requestedAt} 신청{p.notifiedAt ? ` · ${p.notifiedAt} 알림 보냄` : ""}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
