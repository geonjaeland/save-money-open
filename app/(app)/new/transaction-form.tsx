"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { saveTransaction, deleteTransaction, type FormState } from "./actions";
import { commaDigits } from "@/lib/format";
import type { Category } from "@/lib/categories";
import { CategoryPicker, AccountOptions, type AccountOption } from "@/components/pickers";
import { matchMemos } from "@/lib/memos";
import { useFormGuard, filled, hasAmount } from "@/components/form-guard";

type TxType = "expense" | "income" | "transfer";

// 수정할 때 채워 넣을 기존 내역
export type InitialTx = {
  id: string;
  type: TxType;
  amount: number;
  date: string;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  memo: string | null;
};

const LAST_ACCOUNT_KEY = "lastAccountId";

export default function TransactionForm({
  categories,
  accounts,
  today,
  memos,
  initial,
  defaultType,
}: {
  categories: Category[];
  accounts: AccountOption[];
  today: string;
  memos: string[]; // 예전에 적은 메모 (자동완성)
  initial?: InitialTx;
  defaultType?: TxType;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveTransaction, {});
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState("");
  const [type, setType] = useState<TxType>(initial?.type ?? defaultType ?? "expense");
  const [amount, setAmount] = useState(initial ? initial.amount.toLocaleString("ko-KR") : "");
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const usable = accounts.filter((a) => !a.archived_at || a.id === initial?.account_id || a.id === initial?.to_account_id);
  const [accountId, setAccountId] = useState(initial?.account_id ?? usable[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(initial?.to_account_id ?? "");

  const [memo, setMemo] = useState(initial?.memo ?? "");
  const [typing, setTyping] = useState(false); // 메모를 적는 중에만 추천을 보여 줌
  const hints = typing ? matchMemos(memos, memo) : [];

  // 새로 입력할 때만: 마지막에 쓴 결제수단 기억하기
  useEffect(() => {
    if (initial) return;
    try {
      const saved = localStorage.getItem(LAST_ACCOUNT_KEY);
      if (saved && usable.some((a) => a.id === saved)) setAccountId(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const guard = useFormGuard((fd) => {
    if (!initial) {
      try { localStorage.setItem(LAST_ACCOUNT_KEY, accountId); } catch {}
    }
    formAction(fd);
  }, (fd) => [
    { id: "amount", label: "금액", ok: hasAmount(fd) },
    { id: "account_id", label: type === "transfer" ? "보내는 계좌" : type === "income" ? "받은 계좌" : "결제수단", ok: filled(fd, "account_id") },
    { id: "to_account_id", label: "받는 계좌", ok: type !== "transfer" || filled(fd, "to_account_id") },
    { id: "date", label: "날짜", ok: filled(fd, "date") },
  ]);

  return (
    <form {...guard.formProps}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="category_id" value={type === "transfer" ? "" : categoryId} />

      <div className="segmented" style={{ marginBottom: 16 }}>
        {([["expense", "지출"], ["income", "수입"], ["transfer", "이체"]] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={type === value ? "active" : ""}
            onClick={() => {
              if (value !== type) setCategoryId("");
              setType(value);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="form-list section">
        <div className="field amount-field">
          <label htmlFor="amount">금액</label>
          <input
            id="amount"
            name="amount"
            inputMode="numeric"
            placeholder="0"
            autoFocus={!initial}
            value={amount}
            className={type}
            onChange={(e) => setAmount(commaDigits(e.target.value))}
          />
          <span className="muted">원</span>
        </div>
      </div>

      {type !== "transfer" && (
        <div className="section">
          <div className="section-title"><span>분류</span><Link href={`/settings/categories?type=${type}`}>분류 편집</Link></div>
          <div className="card">
            <CategoryPicker categories={categories} type={type} value={categoryId} onChange={setCategoryId} />
          </div>
        </div>
      )}

      <div className="form-list section">
        <div className="field">
          <label htmlFor="account_id">{type === "transfer" ? "보내는 계좌" : type === "income" ? "받은 계좌" : "결제수단"}</label>
          <select
            id="account_id"
            name="account_id"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              if (e.target.value === toAccountId) setToAccountId("");
            }}
          >
            <AccountOptions accounts={usable} />
          </select>
        </div>
        {type === "transfer" && (
          <div className="field">
            <label htmlFor="to_account_id">받는 계좌</label>
            <select id="to_account_id" name="to_account_id" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
              <option value="" disabled>선택</option>
              <AccountOptions accounts={usable} exclude={accountId} />
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="date">날짜</label>
          <input id="date" name="date" type="date" defaultValue={initial?.date ?? today} required />
        </div>
        <div className="field">
          <label htmlFor="memo">메모</label>
          <input id="memo" name="memo" placeholder="예: 이마트 장보기" autoComplete="off" value={memo} onChange={(e) => { setMemo(e.target.value); setTyping(true); }} maxLength={200} />
        </div>
        {hints.length > 0 && (
          <div className="hints" role="group" aria-label="예전에 적은 메모">
            {hints.map((m) => (
              <button key={m} type="button" onClick={() => { setMemo(m); setTyping(false); }}>{m}</button>
            ))}
          </div>
        )}
      </div>

      {guard.notice}
      {state.error && <p className="error">{state.error}</p>}
      {deleteError && <p className="error">{deleteError}</p>}
      <button type="submit" className="btn" disabled={pending || deleting}>{pending ? "저장 중…" : initial ? "수정 저장" : "저장"}</button>

      {initial && (
        <button
          type="button"
          className="btn danger"
          disabled={pending || deleting}
          onClick={() => {
            if (!confirm("이 내역을 삭제할까요?")) return;
            setDeleteError("");
            startDelete(async () => {
              const res = await deleteTransaction(initial.id, initial.date.slice(0, 7));
              if (res?.error) setDeleteError(res.error);
            });
          }}
        >
          {deleting ? "삭제 중…" : "삭제"}
        </button>
      )}
    </form>
  );
}
