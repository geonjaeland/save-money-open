"use client";

// 내역 한 줄: 왼쪽으로 밀면 수정·삭제 버튼이 나옴 (누르면 지금처럼 수정 화면으로)
//   브라우저의 가로 스크롤을 그대로 써서 위아래로 넘길 때 걸리지 않음
import Link from "next/link";
import { useRef, useTransition, type ReactNode } from "react";
import { deleteTransaction } from "@/app/(app)/new/actions";

let opened: HTMLElement | null = null; // 마지막으로 만진 줄. 열려 있는 줄은 하나만
const close = (el: HTMLElement | null) => el?.scrollTo({ left: 0, behavior: "smooth" });

export default function SwipeRow({ id, month, label, children }: { id: string; month: string; label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();

  return (
    <div
      ref={row}
      className={`swipe${pending ? " busy" : ""}`}
      onPointerDown={() => {
        // 다른 줄을 만지면 열려 있던 줄은 닫기 (닫히는 줄이 새로 여는 줄을 건드리지 않게, 스크롤이 아니라 손이 닿을 때)
        if (opened !== row.current) { close(opened); opened = row.current; }
      }}
    >
      <Link
        href={`/tx/${id}`}
        className="cell"
        onClick={(e) => {
          // 밀어서 열어 둔 줄을 누르면 닫기만 함
          if ((row.current?.scrollLeft ?? 0) > 8) { e.preventDefault(); close(row.current); }
        }}
      >
        {children}
      </Link>
      <div className="swipe-actions">
        <Link href={`/tx/${id}`} aria-label={`${label} 수정`}>수정</Link>
        <button
          type="button"
          aria-label={`${label} 삭제`}
          disabled={pending}
          onClick={() => {
            if (!confirm(`이 내역을 삭제할까요?\n${label}`)) { close(row.current); return; }
            start(async () => {
              const res = await deleteTransaction(id, month, true);
              if (res?.error) alert(`삭제하지 못했어요. ${res.error}`);
            });
          }}
        >
          {pending ? "…" : "삭제"}
        </button>
      </div>
    </div>
  );
}
