// 반복 내역: 월 반복 지출 · 수입 · 자동 이체
import { soft, tintBg } from "@/lib/colors";
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite } from "@/lib/data";
import { won, todayKST } from "@/lib/format";
import PageHeader from "@/components/page-header";
import { IconPlus, IconChevronRight } from "@/components/icons";
import { ToggleRecurring } from "./toggle";

type Rule = {
  id: string; type: "income" | "expense" | "transfer"; amount: number; account_id: string; to_account_id: string | null;
  category_id: string | null; memo: string | null; day_of_month: number; start_month: string; end_month: string | null;
  last_month: string | null; active: boolean;
};

// 다음에 기록될 날짜
function nextDate(r: Rule, today: string) {
  if (!r.active) return null;
  const clamp = (y: number, m: number) => {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(r.day_of_month, last)).padStart(2, "0")}`;
  };
  let [y, m] = (r.last_month ? r.last_month : r.start_month).slice(0, 7).split("-").map(Number);
  if (r.last_month) { m += 1; if (m > 12) { m = 1; y += 1; } }
  const start = r.start_month.slice(0, 7);
  for (let i = 0; i < 24; i++) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    if (r.end_month && ym > r.end_month.slice(0, 7)) return null;
    const d = clamp(y, m);
    if (ym >= start && d >= today) return d;
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return null;
}

export default async function RecurringPage() {
  const { supabase, householdId } = await requireHousehold();
  const [{ data }, tree, accounts] = await Promise.all([
    supabase.from("recurring_rules")
      .select("id, type, amount, account_id, to_account_id, category_id, memo, day_of_month, start_month, end_month, last_month, active")
      .eq("household_id", householdId).order("day_of_month"),
    loadCategories(supabase, householdId),
    loadAccountsLite(supabase, householdId),
  ]);
  const rules = (data ?? []) as Rule[];
  const accName = new Map(accounts.map((a) => [a.id, a.name]));
  const today = todayKST();
  const monthly = (t: string) => rules.filter((r) => r.active && r.type === t).reduce((s, r) => s + r.amount, 0);

  const sections: [string, Rule["type"]][] = [["반복 지출", "expense"], ["반복 수입", "income"], ["자동 이체", "transfer"]];

  return (
    <div className="narrow">
      <PageHeader title="반복 내역" sub="매달 자동으로 기록돼요">
        <Link href="/recurring/new" className="icon-btn" aria-label="반복 내역 추가"><IconPlus /></Link>
      </PageHeader>

      <div className="stats" style={{ marginBottom: 20 }}>
        <div className="stat"><div className="label">매달 지출</div><div className="value expense">{won(monthly("expense"))}</div></div>
        <div className="stat"><div className="label">매달 수입</div><div className="value income">{won(monthly("income"))}</div></div>
        <div className="stat"><div className="label">매달 이체</div><div className="value">{won(monthly("transfer"))}</div></div>
      </div>

      {rules.length === 0 && (
        <div className="card empty">
          월세, 통신비, 구독료, 월급, 적금 자동이체처럼 매달 같은 내역을 등록해 두면 날짜가 됐을 때 자동으로 기록돼요.
          <Link href="/recurring/new" className="btn" style={{ maxWidth: 260, margin: "16px auto 0" }}>첫 반복 내역 만들기</Link>
        </div>
      )}

      {sections.map(([title, type]) => {
        const list = rules.filter((r) => r.type === type);
        if (!list.length) return null;
        return (
          <section key={type} className="section">
            <div className="section-title"><span>{title}</span><Link href={`/recurring/new?type=${type}`}>추가</Link></div>
            <div className="list">
              {list.map((r) => {
                const major = tree.majorOf(r.category_id);
                const next = nextDate(r, today);
                const name = r.memo || (type === "transfer" ? "자동 이체" : tree.byId.get(r.category_id ?? "")?.name ?? "미분류");
                const where = type === "transfer" ? `${accName.get(r.account_id) ?? "?"} → ${accName.get(r.to_account_id ?? "") ?? "?"}` : `${tree.label(r.category_id)} · ${accName.get(r.account_id) ?? "?"}`;
                return (
                  <div key={r.id} className={`cell${r.active ? "" : " off"}`}>
                    <span className="ico" style={{ background: tintBg(major?.color) }}>{type === "transfer" ? "🔁" : major?.icon || "🧾"}</span>
                    <Link href={`/recurring/${r.id}`} className="cell-main" style={{ color: "inherit" }}>
                      <div className="cell-title">{name}</div>
                      <div className="cell-sub">매월 {r.day_of_month === 31 ? "말일" : `${r.day_of_month}일`} · {where}</div>
                      <div className="cell-sub">{next ? `다음 기록 ${next.slice(5).replace("-", "/")}` : r.active ? "종료됨" : "꺼짐"}</div>
                    </Link>
                    <span className={`cell-value ${type}`}>{won(r.amount)}</span>
                    <ToggleRecurring id={r.id} name={name} active={r.active} rule={r} today={today} />
                    <IconChevronRight className="chev" />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
