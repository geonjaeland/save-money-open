"use client";

// 꺼 둔 반복 내역을 다시 켤 때: 어느 달부터 기록할지 고르기
import { monthLabel } from "@/lib/format";
import { dueMonths, type ResumeRule } from "@/lib/recurring";

export function ResumePicker({ id, rule, months, value, onChange, today }: {
  id: string; rule: ResumeRule; months: string[]; value: string; onChange: (m: string) => void; today: string;
}) {
  const due = dueMonths(rule, value, today);
  return (
    <>
      <div className="form-list">
        <div className="field">
          <label htmlFor={id}>어느 달부터</label>
          <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </div>
      </div>
      <p className="section-foot">
        {due.length === 0
          ? "지금 바로 기록되는 내역은 없고, 그 달의 날짜가 되면 기록돼요."
          : `${due.length === 1 ? monthLabel(due[0]) : `${monthLabel(due[0])} ~ ${monthLabel(due[due.length - 1])}`} 내역 ${due.length}건이 바로 기록돼요.`}
      </p>
    </>
  );
}
