"use client";

import { useEffect, useRef, useState } from "react";
import { csvName, jsonName, zipName } from "@/lib/backup-names";

type Ready = { key: string; files?: File[]; error?: string };

export default function ExportForm({ today }: { today: string }) {
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [type, setType] = useState("");
  const [csv, setCsv] = useState(true);
  const [json, setJson] = useState(true);
  const [opened, setOpened] = useState(0); // 창을 연 횟수 (열 때마다 새로 준비), 0 = 닫힘
  const [canSheet, setCanSheet] = useState(false); // 휴대폰·태블릿의 공유 창을 쓸 수 있는지
  const [ready, setReady] = useState<Ready>({ key: "" });
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const opens = useRef(0);

  const format = csv && json ? "both" : csv ? "csv" : json ? "json" : "";
  const badPeriod = !from || !to || to < from;
  const problem = !format ? "CSV 와 JSON 중 하나 이상 골라 주세요." : csv && badPeriod ? "기간을 확인해 주세요." : "";
  const url = (f: string) => `/api/export?${new URLSearchParams({ format: f, from, to, type })}`;
  const key = opened && canSheet && !problem ? `${opened}|${format}|${from}|${to}|${type}` : "";
  const current = ready.key === key ? ready : null;

  // 컴퓨터는 바로 다운로드가 편하므로 터치 기기에서만 공유 창을 씀
  useEffect(() => {
    try {
      setCanSheet(matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [new File(["a"], "a.csv", { type: "text/csv" })] }));
    } catch {}
  }, []);

  // 공유 창은 누른 직후에만 열 수 있어서 (아이폰), 창이 열려 있는 동안 파일을 미리 받아 둠
  useEffect(() => {
    if (!key) return;
    const stop = new AbortController();
    const load = async (f: "csv" | "json") => {
      const res = await fetch(url(f), { signal: stop.signal });
      if (res.redirected) throw new Error("로그인이 끝났어요. 다시 로그인해 주세요.");
      if (!res.ok) throw new Error(await res.text());
      return new File([await res.blob()], f === "csv" ? csvName(from, to) : jsonName(today), { type: f === "csv" ? "text/csv" : "application/json" });
    };
    Promise.all([...(csv ? [load("csv")] : []), ...(json ? [load("json")] : [])])
      .then((files) => setReady({ key, files }))
      .catch((e: Error) => { if (!stop.signal.aborted) setReady({ key, error: e.message || "파일을 만들지 못했어요. 다시 해 주세요." }); });
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function save() {
    setMsg({});
    const files = current?.files;
    // 공유 창이 없거나 이 형식을 못 보내는 기기는 바로 다운로드
    if (!canSheet || (files && !navigator.canShare({ files }))) {
      location.href = url(format);
      return;
    }
    if (!files) return;
    try {
      await navigator.share({ files });
      setMsg({ ok: "✓ 파일을 보냈어요." });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsg({ error: "공유 창을 열지 못했어요. 다시 눌러 주세요." }); // AbortError = 그냥 닫음
    }
  }

  const waiting = canSheet && !problem && !current;
  const touch = () => setMsg({});

  return (
    <>
      <div className="section-title"><span>백업할 기간</span></div>
      <div className="form-list section">
        <div className="field">
          <label htmlFor="from">시작일</label>
          <input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="to">종료일</label>
          <input id="to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="type">구분</label>
          <select id="type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">전체</option>
            <option value="expense">지출만</option>
            <option value="income">수입만</option>
            <option value="transfer">이체만</option>
          </select>
        </div>
      </div>
      <button type="button" className="btn" onClick={() => { touch(); setOpened(++opens.current); dialog.current?.showModal(); }}>백업하기</button>

      <dialog ref={dialog} className="sheet" aria-label="백업하기" onClose={() => setOpened(0)}>
        <h2>백업하기</h2>
        <p className="muted" style={{ margin: "6px 0 0" }}>저장할 파일을 골라 주세요. 둘 다 골라도 돼요.</p>
        <div className="form-list">
          <label className="field check">
            <span><strong>CSV</strong><small className="muted">{badPeriod ? "기간을 확인해 주세요" : `엑셀로 보는 내역 · ${from} ~ ${to}`}</small></span>
            <input type="checkbox" checked={csv} onChange={(e) => { setCsv(e.target.checked); touch(); }} />
          </label>
          <label className="field check">
            <span><strong>JSON</strong><small className="muted">가계부 전체 보관용 · 모든 기간의 내역·자산·분류·반복·계획</small></span>
            <input type="checkbox" checked={json} onChange={(e) => { setJson(e.target.checked); touch(); }} />
          </label>
        </div>
        {!problem && (
          <p className="muted" style={{ margin: "10px 2px 0", wordBreak: "break-all" }}>
            파일 이름<br />
            {format === "both" && !canSheet ? zipName(from, to) : <>{csv && <>{csvName(from, to)}<br /></>}{json && jsonName(today)}</>}
          </p>
        )}
        {(problem || current?.error || msg.error) && <p className="error" role="alert">{problem || current?.error || msg.error}</p>}
        {msg.ok && <p className="success" role="status">{msg.ok}</p>}
        <div className="btn-row">
          <button type="button" className="btn secondary" onClick={() => dialog.current?.close()}>닫기</button>
          <button type="button" className="btn" disabled={!!problem || waiting || !!current?.error} onClick={save}>{waiting ? "준비 중…" : "저장하기"}</button>
        </div>
      </dialog>
    </>
  );
}
