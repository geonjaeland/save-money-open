"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { won } from "@/lib/format";
import { deleteAccount, restoreAccount } from "./actions";

export function RestoreButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="text-btn" disabled={pending} onClick={() => start(async () => { await restoreAccount(id); })}>
      {pending ? "…" : "되살리기"}
    </button>
  );
}

export type LinkedRule = { id: string; name: string; amount: number; active: boolean };

// 삭제 전에 남은 잔액과 함께 사라지는(멈추는) 반복 내역을 보여 줌
export function DeleteAccountButton({ id, name, archived, balance, txCount, rules }: {
  id: string; name: string; archived: boolean; balance: number; txCount: number; rules: LinkedRule[];
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = txCount > 0; // 내역이 있으면 기록은 남기고 숨기기만 함
  const affected = keep ? rules.filter((r) => r.active) : rules;

  if (archived) {
    return (
      <>
        <button type="button" className="btn secondary" disabled={pending} onClick={() => start(async () => {
          const r = await restoreAccount(id);
          setMsg(r.error ?? r.message ?? "");
        })}>
          {pending ? "…" : "되살리기"}
        </button>
        {msg && <p className="section-foot">{msg}</p>}
      </>
    );
  }

  return (
    <>
      <button type="button" className="btn danger" disabled={pending} onClick={() => {
        setMsg("");
        setNote(`해지 · ${new Date().toLocaleDateString("sv-SE")}`);
        dialog.current?.showModal();
      }}>
        삭제
      </button>
      {msg && <p className="section-foot">{msg}</p>}

      <dialog ref={dialog} className="sheet" aria-label="계좌 삭제">
        <h2>‘{name}’ 삭제할까요?</h2>
        {balance !== 0 && (
          <div className="card warn" style={{ marginTop: 12 }}>
            <strong>{balance > 0 ? `잔액 ${won(balance)}이 남아 있어요.` : `갚을 돈 ${won(-balance)}이 남아 있어요.`}</strong>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              삭제하면 순자산 계산에서 빠져요.
              {balance > 0 && <> 돈을 옮기려면 먼저 <Link href={`/assets/transfer?from=${id}`}>이체</Link>해 주세요.</>}
            </p>
          </div>
        )}
        {affected.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <strong>{keep ? `함께 멈추는 반복 내역 ${affected.length}개` : `함께 지워지는 반복 내역 ${affected.length}개`}</strong>
            <ul className="muted" style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {affected.map((r) => <li key={r.id}>{r.name} · 매달 {won(r.amount)}</li>)}
            </ul>
          </div>
        )}
        <p className="muted" style={{ margin: "12px 0 0" }}>
          {keep
            ? `내역 ${txCount.toLocaleString("ko-KR")}건은 그대로 남고, 계좌만 목록에서 숨겨요. 나중에 되살릴 수 있어요.`
            : "이 계좌로 적은 내역이 없어서 완전히 지워지고, 되살릴 수 없어요."}
        </p>
        {keep && (
          <div className="form-list">
            <div className="field">
              <label htmlFor="delete-note">남길 메모</label>
              <input id="delete-note" value={note} maxLength={200} placeholder="예: 해지, 상환 완료" onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
        )}
        {msg && <p className="error">{msg}</p>}
        <div className="btn-row">
          <button type="button" className="btn secondary" disabled={pending} onClick={() => dialog.current?.close()}>취소</button>
          <button type="button" className="btn danger" disabled={pending} onClick={() => start(async () => {
            const r = await deleteAccount(id, note);
            setMsg(r?.error ?? r?.message ?? "");
            if (!r?.error) dialog.current?.close();
          })}>
            {pending ? "삭제 중…" : "삭제"}
          </button>
        </div>
      </dialog>
    </>
  );
}
