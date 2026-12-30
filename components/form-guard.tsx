"use client";

// 입력 화면 공통: 빠진 항목을 이름으로 알려 주고, 저장에 실패해도 적어 둔 내용을 지우지 않음
//   (<form action> 은 저장 시도 뒤 입력칸을 처음 값으로 되돌려서 onSubmit 으로 보냄)
import { startTransition, useEffect, useRef, useState, type FormEvent } from "react";

export type Need = { id: string; label: string; ok: boolean }; // id = 그 입력칸의 id

export const filled = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim() !== "";
export const hasAmount = (fd: FormData, name = "amount") => Number(String(fd.get(name) ?? "").replace(/[^0-9]/g, "")) > 0;

export function useFormGuard(action: (fd: FormData) => void, needs: (fd: FormData) => Need[]) {
  const ref = useRef<HTMLFormElement>(null);
  const [missing, setMissing] = useState<Need[]>([]);
  const [, tick] = useState(0);

  const check = () => (ref.current ? needs(new FormData(ref.current)).filter((n) => !n.ok) : []);
  const mark = (list: Need[]) => {
    ref.current?.querySelectorAll("[data-missing]").forEach((el) => el.removeAttribute("data-missing"));
    for (const n of list) document.getElementById(n.id)?.setAttribute("data-missing", "");
  };

  // 안내가 떠 있는 동안에는 채운 항목을 안내에서 바로 빼기
  useEffect(() => {
    if (!missing.length) return;
    const left = check().filter((n) => missing.some((m) => m.id === n.id));
    mark(left);
    if (left.length !== missing.length) setMissing(left);
  });

  const formProps = {
    ref,
    noValidate: true,
    onChange: () => { if (missing.length) tick((n) => n + 1); },
    onSubmit: (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const list = check();
      mark(list);
      setMissing(list);
      if (list.length) {
        document.getElementById(list[0].id)?.focus();
        return;
      }
      const fd = new FormData(e.currentTarget);
      startTransition(() => action(fd));
    },
  };

  const notice = missing.length > 0 && (
    <p className="error" role="alert">아직 안 쓴 항목이 있어요: <strong>{missing.map((m) => m.label).join(", ")}</strong></p>
  );
  return { formProps, notice };
}
