"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { transferMoney, type ActionState } from "../actions";
import { commaDigits } from "@/lib/format";
import { AccountOptions, type AccountOption } from "@/components/pickers";
import { useFormGuard, filled, hasAmount } from "@/components/form-guard";
import { IconSwap } from "@/components/icons";

export default function TransferForm({ accounts, today, from: f0, to: t0 }: { accounts: AccountOption[]; today: string; from?: string; to?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(transferMoney, {});
  const [from, setFrom] = useState(f0 ?? accounts[0]?.id ?? "");
  const [to, setTo] = useState(t0 && t0 !== f0 ? t0 : "");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");

  // 저장에 성공하면 금액·메모 비우기
  useEffect(() => {
    if (state.ok) { setAmount(""); setMemo(""); }
  }, [state.at, state.ok]);

  const guard = useFormGuard(action, (fd) => [
    { id: "from", label: "보내는 계좌", ok: filled(fd, "from") },
    { id: "to", label: "받는 계좌", ok: filled(fd, "to") },
    { id: "amount", label: "금액", ok: hasAmount(fd) },
    { id: "date", label: "날짜", ok: filled(fd, "date") },
  ]);

  return (
    <form {...guard.formProps}>
      <div className="form-list section">
        <div className="field">
          <label htmlFor="from">보내는 계좌</label>
          <select id="from" name="from" value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value === to) setTo(""); }}>
            <AccountOptions accounts={accounts} />
          </select>
        </div>
        <div className="field" style={{ justifyContent: "center", minHeight: 40 }}>
          <button type="button" className="swap-btn" aria-label="보내는 계좌와 받는 계좌 바꾸기" onClick={() => { if (to) { setFrom(to); setTo(from); } }}>
            <IconSwap />
          </button>
        </div>
        <div className="field">
          <label htmlFor="to">받는 계좌</label>
          <select id="to" name="to" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="" disabled>선택</option>
            <AccountOptions accounts={accounts} exclude={from} />
          </select>
        </div>
      </div>

      <div className="form-list section">
        <div className="field amount-field">
          <label htmlFor="amount">금액</label>
          <input id="amount" name="amount" inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(commaDigits(e.target.value))} />
          <span className="muted">원</span>
        </div>
        <div className="field">
          <label htmlFor="date">날짜</label>
          <input id="date" name="date" type="date" defaultValue={today} required />
        </div>
        {accounts.find((a) => a.id === to)?.type === "card" && (
          <label className="field" htmlFor="prepay" style={{ cursor: "pointer" }}>
            <span className="field-label" style={{ width: "auto", flex: 1 }}>
              이번 달 사용분 선결제
              <div className="muted">체크하면 이번 달 카드값에서 미리 뺀 것으로 계산해요</div>
            </span>
            <input id="prepay" name="prepay" type="checkbox" style={{ flex: "none", width: 22, height: 22, accentColor: "var(--tint)" }} />
          </label>
        )}
        <div className="field">
          <label htmlFor="memo">메모</label>
          <input id="memo" name="memo" maxLength={200} placeholder="예: 적금 넣기" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>
      </div>

      {guard.notice}
      {state.error && <p className="error">{state.error}</p>}
      {state.ok && <p className="success">{state.ok}</p>}
      <button type="submit" className="btn" disabled={pending}>{pending ? "옮기는 중…" : "이체하기"}</button>
      <p className="section-foot" style={{ textAlign: "center", marginTop: 12 }}>
        매달 같은 날 옮기나요? <Link href={`/recurring/new?type=transfer${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`}>자동 이체 만들기</Link>
      </p>
    </form>
  );
}
