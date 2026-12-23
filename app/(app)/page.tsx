// 홈: 검색 · 이번 달 통계 (수입/지출/대분류별 지출) · 전체 저축액 · 최근 내역
import { tintBg, pastelAt, donutGradient } from "@/lib/colors";
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { pickMonth, monthRange, monthLabel, won, shortWon, todayKST } from "@/lib/format";
import { loadCategories } from "@/lib/categories";
import { loadAssets, assetTotals, ddayLabel } from "@/lib/assets";
import MaturityBanner from "@/components/maturity-banner";
import { loadBudgets } from "@/lib/budget";
import { TX_COLUMNS, type Tx } from "@/lib/data";
import DonutLabels from "@/components/donut-labels";
import PageHeader from "@/components/page-header";
import TxList from "@/components/tx-list";
import { IconSearch, IconChevronLeft, IconChevronRight } from "@/components/icons";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: monthParam } = await searchParams;
  const month = pickMonth(monthParam);
  const { start, end, prev, next } = monthRange(month);
  const { supabase, householdId, members } = await requireHousehold();

  const [{ data: monthTx }, tree, assets, budget, { data: recent }] = await Promise.all([
    supabase.from("transactions").select("type, amount, category_id")
      .eq("household_id", householdId).in("type", ["income", "expense"]).gte("date", start).lt("date", end).limit(5000),
    loadCategories(supabase, householdId),
    loadAssets(supabase, householdId),
    loadBudgets(supabase, householdId, start),
    supabase.from("transactions").select(TX_COLUMNS).eq("household_id", householdId)
      .gte("date", start).lt("date", end).order("date", { ascending: false }).order("created_at", { ascending: false }).limit(6),
  ]);

  const rows = (monthTx ?? []) as { type: string; amount: number; category_id: string | null }[];
  const income = rows.filter((r) => r.type === "income").reduce((s, r) => s + r.amount, 0);
  const expense = rows.filter((r) => r.type === "expense").reduce((s, r) => s + r.amount, 0);

  // 대분류별 지출
  const byMajor = new Map<string, number>();
  for (const r of rows) {
    if (r.type !== "expense") continue;
    const key = tree.majorOf(r.category_id)?.id ?? "";
    byMajor.set(key, (byMajor.get(key) ?? 0) + r.amount);
  }
  const majorRows = [...byMajor.entries()]
    .map(([id, amount]) => {
      const c = id ? tree.byId.get(id) : undefined;
      return { id, name: c?.name ?? "미분류", icon: c?.icon || "🧾", color: c?.color ?? "#8E8E93", amount };
    })
    .sort((a, b) => b.amount - a.amount);

  const donutBg = donutGradient(majorRows.map((r) => r.amount));

  // 전체 저축액: 자산 > 저축 의 소분류별
  const active = assets.accounts.filter((a) => !a.archived_at);
  const savingsMajors = assets.groups.filter((g) => !g.parent_id && g.kind === "savings");
  const savingsAccounts = active.filter((a) => a.type === "savings" || assets.majorOfGroup(a.group_id)?.kind === "savings");
  const savingsTotal = savingsAccounts.reduce((s, a) => s + a.balance, 0);
  const savingsBySub: { id: string; name: string; total: number; accounts: typeof active }[] = [];
  for (const major of savingsMajors) {
    for (const sub of assets.groups.filter((g) => g.parent_id === major.id)) {
      const list = savingsAccounts.filter((a) => a.group_id === sub.id);
      savingsBySub.push({ id: sub.id, name: sub.name, total: list.reduce((s, a) => s + a.balance, 0), accounts: list });
    }
  }
  const unsorted = savingsAccounts.filter((a) => !savingsBySub.some((g) => g.accounts.includes(a)));
  if (unsorted.length) savingsBySub.push({ id: "etc", name: "기타 저축", total: unsorted.reduce((s, a) => s + a.balance, 0), accounts: unsorted });
  const totals = assetTotals(assets.accounts);

  const accountName = new Map(assets.accounts.map((a) => [a.id, a.name]));
  const memberName = new Map(members.map((m) => [m.user_id, m.nickname]));
  const overBudget = budget.total ? expense > budget.total : false;

  return (
    <>
      <form action="/search" className="search" role="search">
        <IconSearch />
        <input name="q" type="search" placeholder="내역 검색 (메모, 분류, 결제수단, 금액)" enterKeyHint="search" autoComplete="off" />
      </form>

      <PageHeader title={monthLabel(month)} sub="월별 통계">
        <Link href={`/?month=${prev}`} className="icon-btn" aria-label="이전 달"><IconChevronLeft /></Link>
        <Link href={`/?month=${next}`} className="icon-btn" aria-label="다음 달"><IconChevronRight /></Link>
      </PageHeader>

      <MaturityBanner accounts={assets.accounts} today={todayKST()} />

      <div className="stats" style={{ marginBottom: 16 }}>
        <div className="stat"><div className="label">월 수입</div><div className="value income">{shortWon(income)}</div><div className="foot">{won(income)}</div></div>
        <div className="stat"><div className="label">월 지출</div><div className="value expense">{shortWon(expense)}</div><div className="foot">{won(expense)}</div></div>
        <div className="stat"><div className="label">남은 돈</div><div className={`value${income - expense < 0 ? " expense" : ""}`}>{shortWon(income - expense)}</div><div className="foot">{won(income - expense)}</div></div>
      </div>

      {budget.total !== null && budget.total > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="row">
            <strong>예산 {won(budget.total)}</strong>
            <span className={overBudget ? "expense" : "muted"}>
              {overBudget ? `${won(expense - budget.total)} 초과` : `${won(budget.total - expense)} 남음`}
            </span>
          </div>
          <div className={`bar${overBudget ? " over" : ""}`}><span style={{ width: `${Math.min(100, (expense / budget.total) * 100)}%` }} /></div>
        </div>
      )}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title"><h2>대분류별 지출</h2><Link href={`/stats?month=${month}`}>자세히</Link></div>
          {majorRows.length === 0 ? (
            <div className="empty">이 달의 지출이 없어요.</div>
          ) : (
            <>
              <div className="donut-wrap" style={{ marginBottom: 12 }}>
                <div className="donut" style={{ background: donutBg }}>
                  <DonutLabels values={majorRows.map((r) => r.amount)} />
                  <div className="donut-center">지출<strong>{shortWon(expense)}</strong></div>
                </div>
                <div className="stack" style={{ flex: 1, minWidth: 0 }}>
                  {majorRows.slice(0, 5).map((r, i) => (
                    <div key={r.id || "none"} className="row" style={{ fontSize: 14 }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                        <span className="dot" style={{ background: pastelAt(i) }} />
                        <span className="cell-title" style={{ fontSize: 14 }}>{r.name}</span>
                      </span>
                      <span className="muted">{Math.round((r.amount / expense) * 100)}%</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="list inset" style={{ boxShadow: "none", margin: "0 -16px -16px", borderRadius: 0 }}>
                {majorRows.map((r, i) => (
                  <Link key={r.id || "none"} href={`/history?month=${month}&cat=${r.id || "none"}`} className="cell">
                    <span className="ico sm" style={{ background: tintBg(r.color) }}>{r.icon}</span>
                    <span className="cell-main">
                      <div className="cell-title">{r.name}</div>
                      <div className="bar"><span style={{ width: `${(r.amount / majorRows[0].amount) * 100}%`, background: pastelAt(i) }} /></div>
                    </span>
                    <span className="cell-value">{won(r.amount)}</span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="card">
          <div className="card-title"><h2>전체 저축액</h2><Link href="/assets">자산</Link></div>
          <div className="hero" style={{ padding: "0 0 12px" }}>
            <div className="big positive">{won(savingsTotal)}</div>
            <div className="muted">순자산 {won(totals.net)} · 자산 {shortWon(totals.assets)} · 부채 {shortWon(totals.debts)}</div>
          </div>
          {savingsBySub.length === 0 ? (
            <div className="empty">저축 계좌가 없어요. <Link href="/assets/new?kind=savings">추가하기</Link></div>
          ) : (
            <div className="list inset" style={{ boxShadow: "none", margin: "0 -16px -16px", borderRadius: 0 }}>
              {savingsBySub.map((g) => (
                <div key={g.id}>
                  <div className="cell">
                    <span className="ico sm" style={{ background: tintBg("#34C759") }}>🐷</span>
                    <span className="cell-main"><div className="cell-title"><strong>{g.name}</strong></div>
                      <div className="cell-sub">{g.accounts.length}개 · {savingsTotal ? Math.round((g.total / savingsTotal) * 100) : 0}%</div></span>
                    <span className="cell-value">{won(g.total)}</span>
                  </div>
                  {g.accounts.map((a) => (
                    <Link key={a.id} href={`/assets/${a.id}`} className="cell indent">
                      <span className="cell-main">
                        <div className="cell-title">{a.name}</div>
                        {a.maturity_date && <div className="cell-sub">만기 {a.maturity_date} · {ddayLabel(a.maturity_date, todayKST())}</div>}
                      </span>
                      <span className="cell-value muted" style={{ fontSize: 15 }}>{won(a.balance)}</span>
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="span-2">
          <div className="section-title"><span>최근 내역</span><Link href={`/history?month=${month}`}>전체 보기</Link></div>
          <TxList txs={(recent ?? []) as Tx[]} tree={tree} accountName={accountName} memberName={memberName} groupByDay={false} empty="이 달의 내역이 없어요." />
        </section>
      </div>
    </>
  );
}
