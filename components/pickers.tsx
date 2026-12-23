"use client";

import { useState } from "react";
import type { Category } from "@/lib/categories";
import { KINDS } from "@/lib/assets";

// 분류 고르기: 대분류 칩 → 소분류 칩. 값은 고른 소분류 id (소분류가 없으면 대분류 id)
export function CategoryPicker({
  categories,
  type,
  value,
  onChange,
}: {
  categories: Category[];
  type: "income" | "expense";
  value: string;
  onChange: (id: string) => void;
}) {
  const majors = categories.filter((c) => c.type === type && !c.parent_id);
  const current = categories.find((c) => c.id === value);
  const [open, setOpen] = useState<string>(current ? current.parent_id ?? current.id : "");
  const subs = categories.filter((c) => c.parent_id === open);
  const openMajor = majors.find((m) => m.id === open);

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="chips">
        {majors.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`chip${open === m.id ? " active" : ""}`}
            onClick={() => {
              if (open === m.id) { setOpen(""); onChange(""); return; }
              setOpen(m.id);
              onChange(m.id);
            }}
          >
            {m.icon && <span>{m.icon}</span>}
            {m.name}
          </button>
        ))}
      </div>
      {openMajor && subs.length > 0 && (
        <div className="subchips">
          <div className="muted" style={{ marginBottom: 6 }}>{openMajor.icon} {openMajor.name} › 소분류</div>
          <div className="chips">
            {subs.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`chip sm${value === s.id ? " active" : ""}`}
                onClick={() => onChange(value === s.id ? openMajor.id : s.id)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export type AccountOption = { id: string; name: string; type: string; archived_at?: string | null };

// 결제수단 고르기: 자산 종류별로 묶어서
export function AccountOptions({ accounts, exclude }: { accounts: AccountOption[]; exclude?: string }) {
  return (
    <>
      {KINDS.map((k) => {
        const list = accounts.filter((a) => a.type === k.kind && a.id !== exclude);
        if (!list.length) return null;
        return (
          <optgroup key={k.kind} label={`${k.icon} ${k.label}`}>
            {list.map((a) => (
              <option key={a.id} value={a.id}>{a.name}{a.archived_at ? " (숨김)" : ""}</option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}
