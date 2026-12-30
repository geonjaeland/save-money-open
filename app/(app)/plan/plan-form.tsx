"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { savePlan, deletePlan, type PlanState } from "./actions";
import { commaDigits } from "@/lib/format";
import { useFormGuard, filled } from "@/components/form-guard";
import type { Plan } from "@/lib/plans";

type MemberOpt = { user_id: string; nickname: string };
export type CategoryOpt = { id: string; name: string; icon: string; subs: { id: string; name: string }[] };

export default function PlanForm({ members, categories, initial, thisMonth }: {
  members: MemberOpt[]; categories: CategoryOpt[]; initial?: Plan; thisMonth: string;
}) {
  const [state, action, pending] = useActionState<PlanState, FormData>(savePlan, {});
  const [member, setMember] = useState(initial ? initial.member_id ?? "" : members[0]?.user_id ?? "");
  const [forever, setForever] = useState(initial ? !initial.end_month : false);
  const [amount, setAmount] = useState(initial ? initial.amount.toLocaleString("ko-KR") : "");
  const [deleting, startDelete] = useTransition();
  const [delError, setDelError] = useState("");

  const guard = useFormGuard(action, (fd) => [
    { id: "name", label: "항목", ok: filled(fd, "name") },
    { id: "amount", label: "매달 금액", ok: filled(fd, "amount") },
    { id: "start_month", label: "시작", ok: filled(fd, "start_month") },
    { id: "end_month", label: "언제까지 (계속 내면 ‘계속 유지’를 켜 주세요)", ok: forever || filled(fd, "end_month") },
  ]);

  return (
    <>
      <form {...guard.formProps}>
        {initial && <input type="hidden" name="id" value={initial.id} />}
        <input type="hidden" name="member_id" value={member} />
        {forever && <input type="hidden" name="forever" value="on" />}

        <div className="section">
          <div className="section-title"><span>누가 내나요?</span></div>
          <div className="chips">
            {members.map((m) => (
              <button key={m.user_id} type="button" className={`chip${member === m.user_id ? " active" : ""}`} onClick={() => setMember(m.user_id)}>{m.nickname}</button>
            ))}
            <button type="button" className={`chip${member === "" ? " active" : ""}`} onClick={() => setMember("")}>공동</button>
          </div>
        </div>

        <div className="form-list section">
          <div className="field">
            <label htmlFor="name">항목</label>
            <input id="name" name="name" required maxLength={30} placeholder="예: 생활비, 적금, 보험" defaultValue={initial?.name ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="category_id">분류</label>
            <select id="category_id" name="category_id" defaultValue={initial?.category_id ?? ""}>
              <option value="">미분류</option>
              {categories.flatMap((c) => [
                <option key={c.id} value={c.id}>{`${c.icon} ${c.name}`.trim()}</option>,
                ...c.subs.map((s) => <option key={s.id} value={s.id}>{`　└ ${s.name}`}</option>),
              ])}
            </select>
          </div>
          <div className="field amount-field">
            <label htmlFor="amount">매달 금액</label>
            <input id="amount" name="amount" inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(commaDigits(e.target.value))} required />
            <span className="muted">원</span>
          </div>
          <div className="field">
            <label htmlFor="pay_day">내는 날</label>
            <select id="pay_day" name="pay_day" defaultValue={initial?.pay_day ? String(initial.pay_day) : ""}>
              <option value="">정하지 않음</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>{d === 31 ? "매달 말일" : `매달 ${d}일`}</option>
              ))}
            </select>
          </div>
        </div>

        <p className="section-foot" style={{ paddingTop: 0 }}>분류는 <Link href="/plan/categories">계획 분류</Link>에서 추가·수정할 수 있어요.</p>

        <div className="section-title"><span>입금 계좌</span></div>
        <div className="form-list section">
          <div className="field">
            <label htmlFor="bank">은행</label>
            <input id="bank" name="bank" maxLength={30} placeholder="예: 카카오뱅크" defaultValue={initial?.bank ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="account_number">계좌번호</label>
            <input id="account_number" name="account_number" maxLength={40} inputMode="numeric" placeholder="예: 3333-01-1234567" defaultValue={initial?.account_number ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="holder">예금주</label>
            <input id="holder" name="holder" maxLength={30} placeholder="예: 홍길동" defaultValue={initial?.holder ?? ""} />
          </div>
        </div>

        <div className="section-title"><span>기간</span></div>
        <div className="form-list section">
          <div className="field">
            <label htmlFor="start_month">시작</label>
            <input id="start_month" name="start_month" type="month" required defaultValue={initial?.start_month.slice(0, 7) ?? thisMonth} />
          </div>
          <div className="field">
            <label htmlFor="forever">계속 유지</label>
            <span style={{ flex: 1 }} />
            <button id="forever" type="button" role="switch" aria-checked={forever} className={`switch${forever ? " on" : ""}`} onClick={() => setForever(!forever)}><span /></button>
          </div>
          {!forever && (
            <div className="field">
              <label htmlFor="end_month">언제까지</label>
              <input id="end_month" name="end_month" type="month" required defaultValue={initial?.end_month?.slice(0, 7) ?? ""} />
            </div>
          )}
          <div className="field">
            <label htmlFor="memo">메모</label>
            <input id="memo" name="memo" maxLength={200} placeholder="예: 자동이체 걸어둠" defaultValue={initial?.memo ?? ""} />
          </div>
        </div>
        <p className="section-foot">끝나는 달이 지나면 ‘끝난 계획’으로 옮겨지고 합계에서 빠져요.</p>

        {guard.notice}
        {state.error && <p className="error">{state.error}</p>}
        <button type="submit" className="btn" disabled={pending}>{pending ? "저장 중…" : initial ? "수정 저장" : "계획 추가"}</button>
      </form>

      {initial && (
        <>
          <button type="button" className="btn danger" style={{ marginTop: 10 }} disabled={deleting} onClick={() => {
            if (!confirm(`'${initial.name}' 계획을 삭제할까요?`)) return;
            startDelete(async () => { const r = await deletePlan(initial.id); setDelError(r?.error ?? ""); });
          }}>
            {deleting ? "삭제 중…" : "삭제"}
          </button>
          {delError && <p className="error">{delError}</p>}
        </>
      )}
    </>
  );
}
