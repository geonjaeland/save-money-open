// 통계: 6개월 추이 · 대분류별 지출(소분류 포함) · 사람별 지출
import { tintBg, pastelAt, donutGradient } from "@/lib/colors";
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { won, shortWon, pickMonth, monthRange, monthLabel } from "@/lib/format";
import { loadCategories } from "@/lib/categories";
import { fetchAll } from "@/lib/data";
import DonutLabels from "@/components/donut-labels";
import PageHeader from "@/components/page-header";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";

type Row = { date: string; type: string; amount: number; created_by: string; category_id: string | null };

function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: monthParam } = await searchParams;
  const month = pickMonth(monthParam);
  const { start, end, prev, next } = monthRange(month);
  const trendStart = `${shiftMonth(month, -5)}-01`;

  const { supabase, householdId, members } = await requireHousehold();

  const [rows, tree] = await Promise.all([
    fetchAll<Row>((from, to) =>
      supabase.from("transactions").select("date, type, amount, created_by, category_id")
        .eq("household_id", householdId).in("type", ["income", "expense"])
        .gte("date", trendStart).lt("date", end).order("date").range(from, to) as never),
    loadCategories(supabase, householdId),
  ]);

  // 6개월 추이
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
  const trend = months.map((m) => {
    const list = rows.filter((r) => r.date.startsWith(m));
    return {
      m,
      income: list.filter((r) => r.type === "income").reduce((s, r) => s + r.amount, 0),
      expense: list.filter((r) => r.type === "expense").reduce((s, r) => s + r.amount, 0),
    };
  });
  const trendMax = Math.max(1, ...trend.flatMap((t) => [t.income, t.expense]));

  const txs = rows.filter((r) => r.date >= start);
  const expenses = txs.filter((t) => t.type === "expense");
  const income = txs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);

  // 대분류 → 소분류 합계
  const majors = new Map<string, { amount: number; subs: Map<string, number> }>();
  for (const t of expenses) {
    const major = tree.majorOf(t.category_id);
    const key = major?.id ?? "";
    const entry = majors.get(key) ?? { amount: 0, subs: new Map() };
    entry.amount += t.amount;
    const subKey = t.category_id && t.category_id !== key ? t.category_id : "";
    entry.subs.set(subKey, (entry.subs.get(subKey) ?? 0) + t.amount);
    majors.set(key, entry);
  }
  const majorRows = [...majors.entries()].sort((a, b) => b[1].amount - a[1].amount);

  const donutBg = donutGradient(majorRows.map(([, v]) => v.amount));

  const byPerson = new Map<string, number>();
  for (const t of expenses) byPerson.set(t.created_by, (byPerson.get(t.created_by) ?? 0) + t.amount);
  const nicknameOf = new Map(members.map((m) => [m.user_id, m.nickname]));
  const personRows = [...byPerson.entries()].sort((a, b) => b[1] - a[1]);
  const left = income - totalExpense;

  return (
    <>
      <PageHeader title="통계" sub={monthLabel(month)}>
        <Link href={`/stats?month=${prev}`} className="icon-btn" aria-label="이전 달"><IconChevronLeft /></Link>
        <Link href={`/stats?month=${next}`} className="icon-btn" aria-label="다음 달"><IconChevronRight /></Link>
      </PageHeader>

      <div className="stats" style={{ marginBottom: 16 }}>
        <div className="stat"><div className="label">수입</div><div className="value income">{shortWon(income)}</div><div className="foot">{won(income)}</div></div>
        <div className="stat"><div className="label">지출</div><div className="value expense">{shortWon(totalExpense)}</div><div className="foot">{won(totalExpense)}</div></div>
        <div className="stat">
          <div className="label">남은 돈</div>
          <div className={`value${left < 0 ? " expense" : ""}`}>{shortWon(left)}</div>
          <div className="foot">수입 − 지출</div>
        </div>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title"><h2>최근 6개월</h2></div>
          <div className="trend">
            {trend.map((t) => (
              <Link key={t.m} href={`/stats?month=${t.m}`} className={`trend-col${t.m === month ? " active" : ""}`}>
                <div className="trend-bars">
                  <span style={{ height: `${(t.income / trendMax) * 100}%`, background: "var(--income)" }} title={`수입 ${won(t.income)}`} />
                  <span style={{ height: `${(t.expense / trendMax) * 100}%`, background: "var(--expense)" }} title={`지출 ${won(t.expense)}`} />
                </div>
                <small>{Number(t.m.slice(5))}월</small>
              </Link>
            ))}
          </div>
          <div className="legend"><span><i className="dot" style={{ background: "var(--income)" }} />수입</span><span><i className="dot" style={{ background: "var(--expense)" }} />지출</span></div>
        </section>

        <section className="card">
          <div className="card-title"><h2>지출 구성</h2></div>
          <div className="donut-wrap">
            <div className="donut" style={{ background: donutBg }}>
                  <DonutLabels values={majorRows.map(([, v]) => v.amount)} />
              <div className="donut-center">지출<strong>{shortWon(totalExpense)}</strong></div>
            </div>
            <div className="stack" style={{ flex: 1, minWidth: 0 }}>
              {majorRows.filter(([, v]) => v.amount > 0).slice(0, 6).map(([id, v], i) => {
                const c = tree.byId.get(id);
                return (
                  <div key={id || "none"} className="row" style={{ fontSize: 14 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="dot" style={{ background: pastelAt(i) }} />{c?.name ?? "미분류"}</span>
                    <span className="muted">{Math.round((v.amount / totalExpense) * 100)}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="span-2">
          <div className="section-title"><span>대분류별 지출</span></div>
          <div className="list">
            {majorRows.length === 0 && <div className="empty">이 달의 지출이 없어요.</div>}
            {majorRows.map(([id, v], i) => {
              const c = tree.byId.get(id);
              const subs = [...v.subs.entries()].sort((a, b) => b[1] - a[1]);
              return (
                <details key={id || "none"} className="disclosure">
                  <summary className="cell">
                    <span className="ico" style={{ background: tintBg(c?.color) }}>{c?.icon || "🧾"}</span>
                    <span className="cell-main">
                      <div className="cell-title">{c?.name ?? "미분류"} <span className="muted">{totalExpense ? Math.round((v.amount / totalExpense) * 100) : 0}%</span></div>
                      <div className="bar"><span style={{ width: `${majorRows[0][1].amount ? (v.amount / majorRows[0][1].amount) * 100 : 0}%`, background: pastelAt(i) }} /></div>
                    </span>
                    <span className="cell-value">{won(v.amount)}</span>
                  </summary>
                  {subs.map(([sid, amount]) => (
                    <Link key={sid || "self"} href={`/history?month=${month}&cat=${id || "none"}`} className="cell indent">
                      <span className="cell-main"><div className="cell-title">{sid ? tree.byId.get(sid)?.name ?? "?" : "소분류 없음"}</div></span>
                      <span className="cell-value muted">{won(amount)}</span>
                    </Link>
                  ))}
                </details>
              );
            })}
          </div>
        </section>

        {members.length > 1 && (
          <section className="span-2">
            <div className="section-title"><span>사람별 지출</span></div>
            <div className="list">
              {personRows.length === 0 && <div className="empty">이 달의 지출이 없어요.</div>}
              {personRows.map(([userId, amount]) => (
                <div key={userId} className="cell">
                  <span className="cell-main">
                    <div className="cell-title">{nicknameOf.get(userId) ?? "알 수 없음"}</div>
                    <div className="bar"><span style={{ width: `${(amount / totalExpense) * 100}%` }} /></div>
                  </span>
                  <span className="cell-value">{won(amount)}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
