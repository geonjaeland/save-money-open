"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { toggleRecurring } from "./actions";
import { resumeMonths, type ResumeRule } from "@/lib/recurring";
import { ResumePicker } from "./resume-picker";

// 끄기는 바로, 켜기는 어느 달부터 기록할지 물어본 뒤
export function ToggleRecurring({ id, name, active, rule, today }: { id: string; name: string; active: boolean; rule: ResumeRule; today: string }) {
  const [on, setOn] = useOptimistic(active);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const thisMonth = today.slice(0, 7);
  const months = resumeMonths(rule, thisMonth);
  const [picked, setPicked] = useState("");
  const month = months.includes(picked) ? picked : months.includes(thisMonth) ? thisMonth : months[0] ?? "";

  const open = () => { setPicked(""); setError(""); dialog.current?.showModal(); };
  const turnOff = () => start(async () => {
    setOn(false);
    const r = await toggleRecurring(id, false);
    if (r.error) alert(r.error);
  });
  const turnOn = () => start(async () => {
    const r = await toggleRecurring(id, true, month);
    if (r.error) setError(r.error);
    else dialog.current?.close();
  });

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={on ? "끄기" : "켜기"}
        className={`switch${on ? " on" : ""}`}
        disabled={pending}
        onClick={on ? turnOff : open}
      >
        <span />
      </button>
      <dialog ref={dialog} className="sheet" aria-label="반복 내역 다시 켜기">
        <h2>‘{name}’ 다시 켜기</h2>
        {months.length === 0 ? (
          <p className="muted">끝나는 달이 지나서 더 기록할 달이 없어요. 항목을 눌러 끝나는 달을 먼저 고쳐 주세요.</p>
        ) : (
          <>
            <p className="muted">어느 달부터 다시 기록할까요? 그 전 달은 건너뛰어요.</p>
            <ResumePicker id={`resume-${id}`} rule={rule} months={months} value={month} onChange={setPicked} today={today} />
          </>
        )}
        {error && <p className="error">{error}</p>}
        <div className="btn-row">
          <button type="button" className="btn secondary" disabled={pending} onClick={() => dialog.current?.close()}>{months.length ? "취소" : "닫기"}</button>
          {months.length > 0 && <button type="button" className="btn" disabled={pending} onClick={turnOn}>{pending ? "켜는 중…" : "켜기"}</button>}
        </div>
      </dialog>
    </>
  );
}
