"use client";

import { useState } from "react";

export default function ExportForm({ presets }: { presets: { label: string; from: string; to: string }[] }) {
  const [from, setFrom] = useState(presets[0].from);
  const [to, setTo] = useState(presets[0].to);
  const [type, setType] = useState("");

  return (
    <form action="/api/export" method="get">
      <div className="chips section">
        {presets.map((p) => (
          <button key={p.label} type="button" className={`chip${from === p.from && to === p.to ? " active" : ""}`} onClick={() => { setFrom(p.from); setTo(p.to); }}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="form-list section">
        <div className="field">
          <label htmlFor="from">시작일</label>
          <input id="from" name="from" type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="to">종료일</label>
          <input id="to" name="to" type="date" required value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="type">구분</label>
          <select id="type" name="type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">전체</option>
            <option value="expense">지출만</option>
            <option value="income">수입만</option>
            <option value="transfer">이체만</option>
          </select>
        </div>
      </div>
      <button type="submit" className="btn" disabled={!from || !to || to < from}>CSV 다운로드</button>
    </form>
  );
}
