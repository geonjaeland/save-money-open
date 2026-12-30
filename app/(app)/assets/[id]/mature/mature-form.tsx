"use client";

import { useActionState, useState } from "react";
import { matureAccount, type ActionState } from "../../actions";
import { commaDigits } from "@/lib/format";
import type { Category } from "@/lib/categories";
import { CategoryPicker, AccountOptions, type AccountOption } from "@/components/pickers";
import { useFormGuard, filled } from "@/components/form-guard";
import { IconPlus } from "@/components/icons";

const num = (s: string) => Number(s.replace(/[^0-9]/g, "")) || 0;
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export default function MatureForm({
  id,
  name,
  balance,
  today,
  accounts,
  categories,
  defaultInterestCat,
}: {
  id: string;
  name: string;
  balance: number;
  today: string;
  accounts: AccountOption[];
  categories: Category[];
  defaultInterestCat: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(matureAccount, {});
  const [interest, setInterest] = useState("");
  const [interestCat, setInterestCat] = useState(defaultInterestCat);
  const [rows, setRows] = useState([{ to: "", amount: "" }]);
  const [used, setUsed] = useState("");
  const [usedCat, setUsedCat] = useState("");

  const total = balance + num(interest);
  const out = rows.reduce((s, r) => s + num(r.amount), 0) + num(used);
  const left = total - out;
  const setRow = (i: number, patch: Partial<{ to: string; amount: string }>) =>
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  // 남은 금액을 이 줄에 모두 넣기
  const fillRest = (i: number) => setRow(i, { amount: commaDigits(String(Math.max(0, left + num(rows[i].amount)))) });

  const guard = useFormGuard(action, (fd) => [
    { id: "date", label: "처리 날짜", ok: filled(fd, "date") },
    ...rows.flatMap((r, i) => [
      { id: `to-${i}`, label: "받는 계좌", ok: !num(r.amount) || !!r.to },
      { id: `amt-${i}`, label: "이체 금액", ok: !r.to || num(r.amount) > 0 },
    ]),
  ]);

  return (
    <form {...guard.formProps}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="interest_category_id" value={interestCat} />
      <input type="hidden" name="used_category_id" value={usedCat} />

      <div className="card hero section">
        <div className="label">돌려받을 금액</div>
        <div className="big">{won(total)}</div>
        <div className="muted">현재 잔액 {won(balance)}{num(interest) > 0 && ` + 이자 ${won(num(interest))}`}</div>
      </div>

      <div className="section-title"><span>1. 만기 이자 (받은 금액, 세금 뗀 뒤)</span></div>
      <div className="form-list section">
        <div className="field">
          <label htmlFor="date">처리 날짜</label>
          <input id="date" name="date" type="date" defaultValue={today} required />
        </div>
        <div className="field">
          <label htmlFor="interest">이자</label>
          <input id="interest" name="interest" inputMode="numeric" placeholder="0" value={interest} onChange={(e) => setInterest(commaDigits(e.target.value))} />
          <span className="muted">원</span>
        </div>
      </div>
      {num(interest) > 0 && (
        <div className="card section"><CategoryPicker categories={categories} type="income" value={interestCat} onChange={setInterestCat} /></div>
      )}

      <div className="section-title"><span>2. 다른 계좌로 옮기기</span></div>
      <div className="form-list section">
        {rows.map((r, i) => (
          <div key={i} style={{ borderTop: i ? "0.5px solid var(--sep)" : undefined }}>
            <div className="field">
              <label htmlFor={`to-${i}`}>받는 계좌</label>
              <select id={`to-${i}`} name="transfer_to" value={r.to} onChange={(e) => setRow(i, { to: e.target.value })}>
                <option value="">선택 안 함</option>
                <AccountOptions accounts={accounts} exclude={id} />
              </select>
            </div>
            <div className="field">
              <label htmlFor={`amt-${i}`}>금액</label>
              <input id={`amt-${i}`} name="transfer_amount" inputMode="numeric" placeholder="0" value={r.amount} onChange={(e) => setRow(i, { amount: commaDigits(e.target.value) })} />
              <button type="button" className="text-btn" onClick={() => fillRest(i)}>남은 금액 전부</button>
            </div>
          </div>
        ))}
        {rows.length < 4 && (
          <button type="button" className="cell center" onClick={() => setRows((rs) => [...rs, { to: "", amount: "" }])}>
            <IconPlus className="inline-ico" /> 계좌 하나 더 나눠 넣기
          </button>
        )}
      </div>

      <div className="section-title"><span>3. 바로 쓴 금액 (선택)</span></div>
      <div className="form-list section">
        <div className="field">
          <label htmlFor="used">사용 금액</label>
          <input id="used" name="used" inputMode="numeric" placeholder="0" value={used} onChange={(e) => setUsed(commaDigits(e.target.value))} />
          <button type="button" className="text-btn" onClick={() => setUsed(commaDigits(String(Math.max(0, left + num(used)))))}>남은 금액 전부</button>
        </div>
        {num(used) > 0 && (
          <div className="field">
            <label htmlFor="used_memo">어디에 썼나요</label>
            <input id="used_memo" name="used_memo" maxLength={100} placeholder="예: 여행 경비, 가전 구입" />
          </div>
        )}
      </div>
      {num(used) > 0 && (
        <div className="card section"><CategoryPicker categories={categories} type="expense" value={usedCat} onChange={setUsedCat} /></div>
      )}

      <div className="section-title"><span>4. 메모</span></div>
      <div className="form-list section">
        <div className="field">
          <label htmlFor="memo">메모</label>
          <input id="memo" name="memo" maxLength={100} placeholder="예: 결혼자금으로 이동" />
        </div>
      </div>

      <div className={`card row section${left !== 0 ? " warn" : ""}`}>
        <strong>남은 금액</strong>
        <strong className={left === 0 ? "positive" : "expense"}>{left === 0 ? "0원 ✓" : won(left)}</strong>
      </div>
      <p className="section-foot">
        남은 금액이 0원이 되면 이자·이체·사용 내역이 기록되고, ‘{name}’은 처리 내용이 적힌 메모와 함께 숨겨져요.
        이 계좌로 넣던 반복 내역(자동 이체)은 멈춰요.
      </p>

      {guard.notice}
      {state.error && <p className="error">{state.error}</p>}
      <button type="submit" className="btn" disabled={pending || left !== 0}>{pending ? "처리 중…" : "만기 처리하고 숨기기"}</button>
    </form>
  );
}
