"use client";

import { useActionState, useState, useTransition } from "react";
import { saveRecurring, deleteRecurring, type RecurringState } from "./actions";
import { commaDigits } from "@/lib/format";
import type { Category } from "@/lib/categories";
import { CategoryPicker, AccountOptions, type AccountOption } from "@/components/pickers";
import { useFormGuard, filled, hasAmount } from "@/components/form-guard";
import { resumeMonths, addMonths, firstPending, isFinished } from "@/lib/recurring";
import { ResumePicker } from "./resume-picker";

type TxType = "expense" | "income" | "transfer";
export type RecurringInitial = {
  id: string;
  type: TxType;
  amount: number;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  memo: string | null;
  day_of_month: number;
  start_month: string;
  end_month: string | null;
  active: boolean;
  last_month: string | null;
};

export default function RecurringForm({
  categories,
  accounts,
  today,
  initial,
  preset,
}: {
  categories: Category[];
  accounts: AccountOption[];
  today: string;
  initial?: RecurringInitial;
  preset?: { type?: TxType; from?: string; to?: string };
}) {
  const [state, action, pending] = useActionState<RecurringState, FormData>(saveRecurring, {});
  const [deleting, startDelete] = useTransition();
  const [type, setType] = useState<TxType>(initial?.type ?? preset?.type ?? "expense");
  const [amount, setAmount] = useState(initial ? initial.amount.toLocaleString("ko-KR") : "");
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const usable = accounts.filter((a) => !a.archived_at || a.id === initial?.account_id || a.id === initial?.to_account_id);
  const [accountId, setAccountId] = useState(initial?.account_id ?? preset?.from ?? usable[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(initial?.to_account_id ?? preset?.to ?? "");
  const [active, setActive] = useState(initial?.active ?? true);
  const thisMonth = today.slice(0, 7);
  // 꺼 둔 것을 켜거나, 이미 끝난 것의 끝나는 달을 늘릴 때: 어느 달부터 기록할지
  const [picked, setPicked] = useState("");
  const [day, setDay] = useState(String(initial?.day_of_month ?? 25));
  const [startMonth, setStartMonth] = useState(initial?.start_month.slice(0, 7) ?? thisMonth);
  const [endMonth, setEndMonth] = useState(initial?.end_month?.slice(0, 7) ?? "");
  const rule = { last_month: initial?.last_month ?? null, start_month: startMonth || thisMonth, end_month: endMonth || null, day_of_month: Number(day) };
  const extended = !!initial && isFinished(initial) && !isFinished(rule) && firstPending(rule) <= thisMonth;
  const resuming = !!initial && active && (!initial.active || extended);
  const months = resuming ? resumeMonths(rule, thisMonth) : [];
  const resume = months.includes(picked) ? picked : months.includes(thisMonth) ? thisMonth : months[0] ?? "";
  const guard = useFormGuard(action, (fd) => [
    { id: "amount", label: "금액", ok: hasAmount(fd) },
    { id: "account_id", label: type === "transfer" ? "보내는 계좌" : type === "income" ? "받는 계좌" : "결제수단", ok: filled(fd, "account_id") },
    { id: "to_account_id", label: "받는 계좌", ok: type !== "transfer" || filled(fd, "to_account_id") },
    { id: "start", label: "시작 달", ok: filled(fd, "start_month") },
  ]);

  return (
    <form {...guard.formProps}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="category_id" value={type === "transfer" ? "" : categoryId} />
      <input type="hidden" name="active" value={active ? "on" : "off"} />

      <div className="segmented" style={{ marginBottom: 16 }}>
        {([["expense", "반복 지출"], ["income", "반복 수입"], ["transfer", "자동 이체"]] as const).map(([v, l]) => (
          <button key={v} type="button" className={type === v ? "active" : ""} onClick={() => { if (v !== type) setCategoryId(""); setType(v); }}>{l}</button>
        ))}
      </div>

      <div className="form-list section">
        <div className="field amount-field">
          <label htmlFor="amount">금액</label>
          <input id="amount" name="amount" inputMode="numeric" placeholder="0" className={type} value={amount} onChange={(e) => setAmount(commaDigits(e.target.value))} />
          <span className="muted">원</span>
        </div>
        <div className="field">
          <label htmlFor="memo">이름·메모</label>
          <input id="memo" name="memo" maxLength={200} placeholder={type === "transfer" ? "예: 적금 자동이체" : type === "income" ? "예: 월급" : "예: 월세, 넷플릭스"} defaultValue={initial?.memo ?? ""} />
        </div>
      </div>

      {type !== "transfer" && (
        <div className="section">
          <div className="section-title"><span>분류</span></div>
          <div className="card"><CategoryPicker categories={categories} type={type} value={categoryId} onChange={setCategoryId} /></div>
        </div>
      )}

      <div className="form-list section">
        <div className="field">
          <label htmlFor="account_id">{type === "transfer" ? "보내는 계좌" : type === "income" ? "받는 계좌" : "결제수단"}</label>
          <select id="account_id" name="account_id" value={accountId} onChange={(e) => { setAccountId(e.target.value); if (e.target.value === toAccountId) setToAccountId(""); }}>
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
          <label htmlFor="day">매월</label>
          <select id="day" name="day_of_month" value={day} onChange={(e) => setDay(e.target.value)}>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}일</option>)}
            <option value="31">말일</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="start">시작 달</label>
          <input id="start" name="start_month" type="month" required value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="end">끝나는 달</label>
          <input id="end" name="end_month" type="month" value={endMonth} onChange={(e) => setEndMonth(e.target.value)} />
        </div>
        {initial && (
          <div className="field">
            <span className="field-label">사용</span>
            <span style={{ flex: 1 }} />
            <button type="button" role="switch" aria-checked={active} className={`switch${active ? " on" : ""}`} onClick={() => setActive(!active)}><span /></button>
          </div>
        )}
      </div>
      <p className="section-foot">
        끝나는 달을 비우면 계속 반복해요. 그 달의 날짜가 되면 내역이 자동으로 기록돼요
        {initial?.last_month ? ` (${addMonths(initial.last_month.slice(0, 7), 1)}월분부터 기록 예정). 고친 내용은 다음 기록부터 적용돼요.` : ". 이번 달 날짜가 이미 지났으면 저장하자마자 기록돼요."}
      </p>

      {resuming && (
        <div className="section">
          <div className="section-title"><span>{initial?.active ? "끝난 반복 이어 가기" : "다시 켜기"}: 어느 달부터 기록할까요?</span></div>
          <input type="hidden" name="resume_month" value={resume} />
          {months.length > 0
            ? <ResumePicker id="resume" rule={rule} months={months} value={resume} onChange={setPicked} today={today} />
            : <p className="error">끝나는 달이 지나서 더 기록할 달이 없어요. 끝나는 달을 고쳐 주세요.</p>}
        </div>
      )}

      {guard.notice}
      {state.error && <p className="error">{state.error}</p>}
      <button type="submit" className="btn" disabled={pending || deleting}>{pending ? "저장 중…" : initial ? "수정 저장" : "반복 내역 만들기"}</button>
      {initial && (
        <button type="button" className="btn danger" disabled={pending || deleting} onClick={() => {
          if (!confirm("이 반복 내역을 삭제할까요?\n\n이미 기록된 내역은 그대로 남아요.")) return;
          startDelete(async () => { await deleteRecurring(initial.id); });
        }}>
          {deleting ? "삭제 중…" : "삭제"}
        </button>
      )}
    </form>
  );
}
