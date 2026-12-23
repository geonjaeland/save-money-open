"use client";

import { useState, useTransition } from "react";
import { deleteAccount, restoreAccount } from "./actions";

export function RestoreButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="text-btn" disabled={pending} onClick={() => start(async () => { await restoreAccount(id); })}>
      {pending ? "…" : "되살리기"}
    </button>
  );
}

export function DeleteAccountButton({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <>
      {archived ? (
        <button type="button" className="btn secondary" disabled={pending} onClick={() => start(async () => {
          const r = await restoreAccount(id);
          setMsg(r.error ?? r.message ?? "");
        })}>
          {pending ? "…" : "되살리기"}
        </button>
      ) : (
        <button
          type="button"
          className="btn danger"
          disabled={pending}
          onClick={() => {
            const note = prompt(
              `'${name}'을(를) 삭제(숨기기)할까요?\n\n내역이 있으면 기록은 남기고 목록에서만 숨겨요.\n남길 메모를 적어 주세요 (예: 해지, 만기, 상환 완료)`,
              `해지 · ${new Date().toLocaleDateString("sv-SE")}`
            );
            if (note === null) return;
            start(async () => {
              const r = await deleteAccount(id, note);
              setMsg(r?.error ?? r?.message ?? "");
            });
          }}
        >
          {pending ? "삭제 중…" : "삭제"}
        </button>
      )}
      {msg && <p className="section-foot">{msg}</p>}
    </>
  );
}
