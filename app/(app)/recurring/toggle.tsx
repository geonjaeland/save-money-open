"use client";

import { useOptimistic, useTransition } from "react";
import { toggleRecurring } from "./actions";

export function ToggleRecurring({ id, active }: { id: string; active: boolean }) {
  const [on, setOn] = useOptimistic(active);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={on ? "끄기" : "켜기"}
      className={`switch${on ? " on" : ""}`}
      onClick={() => start(async () => { setOn(!on); await toggleRecurring(id, !on); })}
    >
      <span />
    </button>
  );
}
