"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { IconChevronLeft, IconRefresh } from "./icons";

// 새로고침: 다른 가족이 올린 내용이 바로 안 보일 때 누르기
export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={`icon-btn${pending ? " spinning" : ""}`}
      aria-label="새로고침"
      title="새로고침"
      onClick={() => start(() => router.refresh())}
    >
      <IconRefresh />
    </button>
  );
}

// 큰 제목 머리말 (iOS large title)
export default function PageHeader({
  title,
  sub,
  back,
  backLabel = "뒤로",
  refresh = true,
  children,
}: {
  title: string;
  sub?: string;
  back?: string;
  backLabel?: string;
  refresh?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <>
      {back && (
        <Link href={back} className="back-link">
          <IconChevronLeft /> {backLabel}
        </Link>
      )}
      <header className="page-header">
        <div>
          {sub && <div className="sub">{sub}</div>}
          <h1 className={title.length > 9 ? "long" : undefined}>{title}</h1>
        </div>
        <div className="header-actions">
          {children}
          {refresh && <RefreshButton />}
        </div>
      </header>
    </>
  );
}
