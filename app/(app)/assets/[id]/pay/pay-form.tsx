"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { payCard, type ActionState } from "../../actions";
import { commaDigits, monthLabel } from "@/lib/format";
import { AccountOptions, type AccountOption } from "@/components/pickers";
import { useFormGuard, filled, hasAmount } from "@/components/form-guard";

export type BillInfo = { month: string; billed: number; paid: number; spent: number; refund: number; prepaid: number };

const num = (s: string) => Number(s.replace(/[^0-9]/g, "")) || 0;
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export default function PayForm({
  cardId,
  cardName,
  bills,
  accounts,
  today,
  defaultFrom,
}: {
  cardId: string;
  cardName: string;
  bills: BillInfo[];
  accounts: AccountOption[];
  today: string;
  defaultFrom?: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(payCard, {});
  const [month, setMonth] = useState(bills[0]?.month ?? "");
  const bill = bills.find((b) => b.month === month);
  const due = Math.max(0, (bill?.billed ?? 0) - (bill?.paid ?? 0));
  const [amount, setAmount] = useState(due ? due.toLocaleString("ko-KR") : "");
  const [leftover, setLeftover] = useState<"" | "discount" | "keep">("");
  const [from, setFrom] = useState(defaultFrom ?? accounts[0]?.id ?? "");
  const isCurrent = month === today.slice(0, 7); // 이번 달 사용분 → 선결제
  const remain = isCurrent ? 0 : due - num(amount);

  // 달을 바꾸면 금액도 그 달 남은 청구액으로
  useEffect(() => {
    setAmount(due ? due.toLocaleString("ko-KR") : "");
    setLeftover("");
  }, [month]); // eslint-disable-line react-hooks/exhaustive-deps

  const guard = useFormGuard(action, (fd) => [
    { id: "from", label: "결제 계좌", ok: filled(fd, "from") },
    { id: "amount", label: "결제 금액", ok: hasAmount(fd) },
    { id: "date", label: "결제 날짜", ok: filled(fd, "date") },
    { id: "leftover", label: "남은 금액 처리 방법", ok: !(hasAmount(fd) && remain > 0) || !!leftover },
  ]);

  if (state.ok) {
    return (
      <div className="card">
        <p className="success" style={{ marginTop: 0 }}>✓ {state.ok}</p>
        <div className="btn-row">
          <Link href={`/assets/${cardId}`} className="btn">카드로 돌아가기</Link>
        </div>
      </div>
    );
  }

  return (
    <form {...guard.formProps}>
      <input type="hidden" name="card_id" value={cardId} />
      <input type="hidden" name="leftover" value={leftover} />

      <div className="section-title"><span>몇 월 카드값인가요? (1일~말일 사용분)</span></div>
      <div className="chips scroll section">
        {bills.map((b) => (
          <button key={b.month} type="button" className={`chip${b.month === month ? " active" : ""}`} onClick={() => setMonth(b.month)}>
            {Number(b.month.slice(5))}월
          </button>
        ))}
      </div>
      <input type="hidden" name="bill_month" value={month} />

      {bill && (
        <div className="card hero section">
          <div className="label">{monthLabel(bill.month)} 청구액 ({cardName})</div>
          <div className="big expense">{won(bill.billed)}</div>
          <div className="muted">
            사용 {won(bill.spent)}
            {bill.refund > 0 && ` · 환불·할인 ${won(bill.refund)}`}
            {bill.prepaid > 0 && ` · 선결제 ${won(bill.prepaid)}`}
          </div>
          {bill.paid > 0 && <div className="muted">이미 낸 금액 {won(bill.paid)} → 남은 금액 {won(due)}</div>}
        </div>
      )}

      <div className="form-list section">
        <div className="field">
          <label htmlFor="from">결제 계좌</label>
          <select id="from" name="from" value={from} onChange={(e) => setFrom(e.target.value)}>
            <AccountOptions accounts={accounts} />
          </select>
        </div>
        <div className="field amount-field">
          <label htmlFor="amount">결제 금액</label>
          <input id="amount" name="amount" inputMode="numeric" placeholder="0" value={amount}
            onChange={(e) => { setAmount(commaDigits(e.target.value)); setLeftover(""); }} />
          <span className="muted">원</span>
        </div>
        <div className="field">
          <label htmlFor="date">결제 날짜</label>
          <input id="date" name="date" type="date" defaultValue={today} required />
        </div>
      </div>
      <p className="section-foot">
        {isCurrent
          ? "이번 달 사용분을 미리 내는 선결제로 기록돼요. 이번 달 카드값에서 빠져요."
          : "카드사 청구서에 적힌 실제 금액을 넣어 주세요."}
      </p>

      {num(amount) > 0 && remain > 0 && (
        <div className="card section warn">
          <strong>결제 후 {won(remain)}이 남아요.</strong>
          <p className="muted" style={{ margin: "4px 0 10px" }}>
            앱에서 계산한 청구액보다 적게 냈어요. 남은 금액을 카드할인으로 처리할까요?
          </p>
          <div className="segmented" id="leftover" tabIndex={-1}>
            <button type="button" className={leftover === "discount" ? "active" : ""} onClick={() => setLeftover("discount")}>카드할인으로 처리</button>
            <button type="button" className={leftover === "keep" ? "active" : ""} onClick={() => setLeftover("keep")}>그대로 두기</button>
          </div>
          <p className="muted" style={{ margin: "10px 0 0" }}>
            {leftover === "discount"
              ? `${monthLabel(month)} 말일에 ‘카드할인’ ${won(remain)}이 기록되고, ${Number(month.slice(5))}월 카드값이 낸 금액과 같아져요.`
              : leftover === "keep"
                ? "남은 금액은 아직 안 낸 카드값으로 남아요. 나중에 더 결제할 수 있어요."
                : "둘 중 하나를 골라 주세요."}
          </p>
        </div>
      )}
      {num(amount) > 0 && remain < 0 && (
        <p className="section-foot">청구액보다 {won(-remain)} 더 내요. 더 낸 금액은 카드 잔액에 남아요.</p>
      )}

      {guard.notice}
      {state.error && <p className="error">{state.error}</p>}
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "결제 기록 중…" : `${won(num(amount))} 결제하기`}
      </button>
    </form>
  );
}
