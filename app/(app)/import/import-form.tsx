"use client";

import { useEffect, useState, useTransition } from "react";
import type { Category } from "@/lib/categories";
import { commaDigits, won } from "@/lib/format";
import { AccountOptions, type AccountOption } from "@/components/pickers";
import { readCardText, saveImport, type Existing, type ImportRow } from "./actions";

type Row = Omit<ImportRow, "amount"> & { key: number; amount: string; on: boolean | null }; // on: null = 자동 (겹치거나 취소된 내역은 끔)
const LAST_KEY = "importAccountId";
const num = (s: string) => Number(s.replace(/[^0-9]/g, ""));
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

export default function ImportForm({ categories, accounts }: { categories: Category[]; accounts: AccountOption[] }) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [existing, setExisting] = useState<Existing[]>([]);
  const [checkAmounts, setCheckAmounts] = useState(false);
  const [accountId, setAccountId] = useState((accounts.find((a) => a.type === "card") ?? accounts[0])?.id ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAST_KEY);
      if (saved && accounts.some((a) => a.id === saved)) setAccountId(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const read = () => start(async () => {
    setError("");
    const res = await readCardText(text);
    if (res.error || !res.rows) { setError(res.error ?? "읽지 못했어요."); return; }
    setExisting(res.existing ?? []);
    setCheckAmounts(!!res.checkAmounts);
    setRows(res.rows.map((r, i) => ({ ...r, key: i, amount: r.amount ? r.amount.toLocaleString("ko-KR") : "", on: null })));
    window.scrollTo(0, 0);
  });

  if (!rows) {
    return (
      <>
        <div className="form-list section">
          <div className="field col">
            <label htmlFor="text">카드 앱에서 복사한 내역</label>
            <textarea id="text" rows={9} value={text} onChange={(e) => { setText(e.target.value); setError(""); }} placeholder={"행복김밥\n2026.12.30 12:30 · 일시불\n8,000원"} style={{ textAlign: "left", lineHeight: 1.6 }} />
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="btn" disabled={pending || !text.trim()} onClick={read}>{pending ? "읽는 중…" : "내역 읽기"}</button>
        <p className="section-foot" style={{ marginTop: 12 }}>
          아이폰은 카드 이용내역 화면을 캡처한 뒤 사진 앱에서 글자를 길게 눌러 ‘모두 선택 → 복사하기’ 하세요. 바로 저장되지 않고, 다음 화면에서 확인한 뒤 저장해요.
        </p>
      </>
    );
  }

  const twin = (r: Row) => existing.find((x) => x.amount === num(r.amount) && days(x.date, r.date) <= 3);
  const isOn = (r: Row) => r.on ?? (!r.cancelled && !twin(r));
  const chosen = rows.filter(isOn);
  const bad = chosen.filter((r) => !num(r.amount) || !r.date);
  const edit = (key: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const majors = categories.filter((c) => !c.parent_id);
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? "다른 계좌";

  const save = () => start(async () => {
    setError("");
    try { localStorage.setItem(LAST_KEY, accountId); } catch {}
    const res = await saveImport(accountId, chosen.map((r) => ({ date: r.date, memo: r.memo, amount: num(r.amount), categoryId: r.categoryId })));
    if (res?.error) setError(res.error);
  });

  return (
    <>
      <div className="form-list section">
        <div className="field">
          <label htmlFor="account">결제수단</label>
          <select id="account" value={accountId} onChange={(e) => setAccountId(e.target.value)}><AccountOptions accounts={accounts} /></select>
        </div>
      </div>
      {checkAmounts && <p className="error" role="alert">읽은 금액의 개수가 내역 수와 달라서 순서대로 넣었어요. 금액을 하나씩 꼭 확인해 주세요.</p>}

      <div className="section-title"><span>읽은 내역 {rows.length}건</span><button type="button" className="text-btn" onClick={() => { setRows(null); setError(""); }}>다시 붙여넣기</button></div>
      {rows.map((r) => {
        const same = twin(r);
        const on = isOn(r);
        const name = r.memo || "이름 없는 내역";
        return (
          <div key={r.key} className="form-list import-row" data-off={on ? undefined : ""}>
            <div className="field">
              <input type="checkbox" aria-label={`${name} 저장하기`} checked={on} onChange={(e) => edit(r.key, { on: e.target.checked })} />
              <input className="memo" aria-label="메모" value={r.memo} maxLength={200} placeholder="메모" onChange={(e) => edit(r.key, { memo: e.target.value })} />
              <input className="amount" aria-label={`${name} 금액`} inputMode="numeric" placeholder="금액 입력" value={r.amount} onChange={(e) => edit(r.key, { amount: commaDigits(e.target.value) })} />
            </div>
            <div className="field">
              <input type="date" aria-label={`${name} 날짜`} value={r.date} onChange={(e) => edit(r.key, { date: e.target.value })} />
              <select aria-label={`${name} 분류`} value={r.categoryId} onChange={(e) => edit(r.key, { categoryId: e.target.value })}>
                <option value="">미분류</option>
                {majors.map((m) => (
                  <optgroup key={m.id} label={`${m.icon} ${m.name}`.trim()}>
                    <option value={m.id}>{m.name}</option>
                    {categories.filter((c) => c.parent_id === m.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
            {r.cancelled && <p className="note">취소된 내역이라 빼 두었어요.</p>}
            {same && <p className="note">이미 적은 것 같아요: {Number(same.date.slice(5, 7))}/{Number(same.date.slice(8))} {same.memo || "메모 없음"} · {accountName(same.account_id)}</p>}
            {on && !num(r.amount) && <p className="note">금액을 읽지 못했어요. 적어 주세요.</p>}
          </div>
        );
      })}

      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="btn" disabled={pending || !chosen.length || bad.length > 0 || !accountId} onClick={save} style={{ marginTop: 16 }}>
        {pending ? "저장 중…" : bad.length ? `금액이나 날짜가 빈 내역 ${bad.length}건` : chosen.length ? `${chosen.length}건 · ${won(chosen.reduce((s, r) => s + num(r.amount), 0))} 저장` : "저장할 내역을 골라 주세요"}
      </button>
    </>
  );
}
