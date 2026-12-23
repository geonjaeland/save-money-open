// 만기 알림: 만기가 지났거나 30일 안에 오는 저축·투자 계좌
import { soft, tintBg } from "@/lib/colors";
import Link from "next/link";
import { daysUntil, ddayLabel, type AccountRow } from "@/lib/assets";
import { won } from "@/lib/format";
import { IconChevronRight } from "./icons";

export default function MaturityBanner({ accounts, today, within = 30 }: { accounts: AccountRow[]; today: string; within?: number }) {
  const list = accounts
    .filter((a) => !a.archived_at && a.maturity_date && daysUntil(a.maturity_date, today) <= within)
    .sort((a, b) => a.maturity_date!.localeCompare(b.maturity_date!));
  if (!list.length) return null;

  return (
    <section className="section">
      <div className="section-title"><span>⏰ 만기 알림</span></div>
      <div className="list">
        {list.map((a) => {
          const due = daysUntil(a.maturity_date!, today) <= 0;
          return (
            <Link key={a.id} href={due ? `/assets/${a.id}/mature` : `/assets/${a.id}`} className="cell">
              <span className="ico" style={{ background: tintBg(due ? "#FF9500" : "#34C759") }}>{due ? "🔔" : "🐷"}</span>
              <span className="cell-main">
                <div className="cell-title">{a.name}</div>
                <div className={`cell-sub${due ? " due" : ""}`}>
                  {a.maturity_date} · {ddayLabel(a.maturity_date!, today)}{due ? " · 눌러서 만기 처리" : ""}
                </div>
              </span>
              <span className="cell-value">{won(a.balance)}</span>
              <IconChevronRight className="chev" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
