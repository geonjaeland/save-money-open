"use client";

// 화면 크기에 따라 모양이 바뀌는 메뉴
//   모바일: 하단 탭 + 떠 있는 추가 버튼 / 태블릿: 왼쪽 아이콘 레일 / 데스크톱: 사이드바
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconHome, IconList, IconWallet, IconChart, IconGear, IconPlan, IconRepeat, IconDownload, IconPlus } from "./icons";

const ITEMS = [
  { href: "/", label: "홈", Icon: IconHome, match: (p: string) => p === "/" || p.startsWith("/search") },
  { href: "/stats", label: "통계", Icon: IconChart, match: (p: string) => p.startsWith("/stats") },
  { href: "/history", label: "내역", Icon: IconList, match: (p: string) => /^\/(history|new|tx|import)/.test(p) },
  { href: "/assets", label: "자산", Icon: IconWallet, match: (p: string) => p.startsWith("/assets") },
  { href: "/plan", label: "계획", Icon: IconPlan, match: (p: string) => p.startsWith("/plan") },
  { href: "/recurring", label: "반복", Icon: IconRepeat, match: (p: string) => p.startsWith("/recurring"), wide: true },
  { href: "/export", label: "백업", Icon: IconDownload, match: (p: string) => p.startsWith("/export"), wide: true },
  { href: "/settings", label: "설정", Icon: IconGear, match: (p: string) => p.startsWith("/settings") },
];

export default function AppNav({ householdName }: { householdName: string }) {
  const pathname = usePathname();
  const onForm = /^\/(new|import|tx\/)/.test(pathname);

  return (
    <>
      <nav className="nav" aria-label="메뉴">
        <div className="nav-brand">
          Save money
          <small>{householdName}</small>
        </div>
        <Link href="/new" className="nav-add-wide">
          <IconPlus /> 내역 추가
        </Link>
        <ul className="nav-links">
          {ITEMS.map(({ href, label, Icon, match, wide }) => (
            <li key={href} className={wide ? "wide-only" : undefined}>
              <Link href={href} className={`nav-link${match(pathname) ? " active" : ""}`} aria-current={match(pathname) ? "page" : undefined}>
                <Icon />
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {!onForm && (
        <Link href="/new" className="fab" aria-label="내역 추가">
          <IconPlus />
        </Link>
      )}
    </>
  );
}
