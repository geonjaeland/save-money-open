// 계획: 가족 구성원별로 매달 내야 하는 돈 — 맨 위 분류별·사람별 비율 막대, 사람별 항목, 예정·끝난 계획
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { won, shortWon, todayKST } from "@/lib/format";
import { pastelAt, soft, tintBg } from "@/lib/colors";
import { loadPlans, loadPlanCategories, planStatus, periodLabel, type Plan } from "@/lib/plans";
import PageHeader from "@/components/page-header";
import { IconPlus, IconChevronRight, IconFolder } from "@/components/icons";

const pct = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const { who: whoParam } = await searchParams;
  const { supabase, householdId, members } = await requireHousehold();
  const [plans, tree] = await Promise.all([loadPlans(supabase, householdId), loadPlanCategories(supabase, householdId)]);
  const month = todayKST().slice(0, 7);

  const active = plans.filter((p) => planStatus(p, month) === "active");
  const upcoming = plans.filter((p) => planStatus(p, month) === "upcoming");
  const ended = plans.filter((p) => planStatus(p, month) === "ended");
  const total = active.reduce((s, p) => s + p.amount, 0);

  // 분류(대분류)별 합계 — 막대 순서는 분류 순서, 미분류는 맨 뒤
  const cats = [
    ...tree.majors.map((m) => ({ key: m.id, name: `${m.icon} ${m.name}`.trim(), color: soft(m.color, 55) })),
    { key: "", name: "미분류", color: "rgba(160, 167, 184, 0.35)" },
  ].map((c) => ({ ...c, sum: active.filter((p) => (tree.majorOf(p.category_id)?.id ?? "") === c.key).reduce((s, p) => s + p.amount, 0) }))
    .filter((c) => c.sum > 0);

  // 사람별 묶음 (구성원 순서 → 공동)
  const people = [
    ...members.map((m) => ({ key: m.user_id, name: m.nickname })),
    { key: "", name: "공동" },
  ].map((who, i) => {
    const mine = (p: Plan) => (p.member_id ?? "") === who.key;
    const list = active.filter(mine);
    return { ...who, color: pastelAt(i), list, upcoming: upcoming.filter(mine), ended: ended.filter(mine), sum: list.reduce((s, p) => s + p.amount, 0) };
  });
  // 막대에는 이번 달 금액이 있는 사람만, 탭에는 계획이 하나라도 있는 사람 (없으면 구성원 모두)
  const barPeople = people.filter((x) => x.list.length > 0);
  const withAny = people.filter((x) => x.list.length + x.upcoming.length + x.ended.length > 0);
  const tabs = withAny.length > 0 ? withAny : people.filter((x) => x.key);
  const tabKey = (key: string) => key || "shared";
  const sel = tabs.find((x) => tabKey(x.key) === whoParam) ?? tabs[0];

  // 대분류별로 묶기: 왼쪽에 대분류 칸, 오른쪽에 항목들 (표처럼)
  const grouped = (list: Plan[], base: number, color?: string) => {
    const order = [...tree.majors.map((m) => m.id), ""];
    const groups = order.map((key) => ({ key, items: list.filter((p) => (tree.majorOf(p.category_id)?.id ?? "") === key) }))
      .filter((g) => g.items.length > 0);
    return (
      <div className="list">
        {groups.map((g) => {
          const m = g.key ? tree.byId.get(g.key) : undefined;
          const sum = g.items.reduce((s, p) => s + p.amount, 0);
          return (
            <div key={g.key || "none"} className="plan-group">
              <div className="plan-cat" style={{ background: m ? tintBg(m.color) : "rgba(160, 167, 184, 0.14)" }}>
                <span className="plan-cat-btn" style={{ background: m ? soft(m.color, 45) : "rgba(160, 167, 184, 0.35)" }}>{m ? `${m.icon} ${m.name}`.trim() : "미분류"}</span>
                <small>{shortWon(sum)}</small>
              </div>
              <div className="plan-items">{g.items.map((p) => item(p, base, color))}</div>
            </div>
          );
        })}
      </div>
    );
  };

  const item = (p: Plan, base: number, color?: string) => (
    <Link key={p.id} href={`/plan/${p.id}`} className="cell">
      <span className="cell-main">
        <div className="cell-title">{p.name}{base > 0 && <span className="muted" style={{ marginLeft: 6, fontSize: 13 }}>{pct(p.amount, base)}%</span>}</div>
        <div className="cell-sub">
          {[p.category_id && tree.majorOf(p.category_id)?.id !== p.category_id ? tree.byId.get(p.category_id!)?.name : "", p.pay_day ? (p.pay_day === 31 ? "매달 말일" : `매달 ${p.pay_day}일`) : "", periodLabel(p, month), p.bank ? `${p.bank} ${p.account_number ?? ""}`.trim() : ""].filter(Boolean).join(" · ")}
        </div>
        {color && base > 0 && <div className="bar"><span style={{ width: `${(p.amount / base) * 100}%`, background: color }} /></div>}
      </span>
      <span className="cell-value">{won(p.amount)}</span>
      <IconChevronRight className="chev" />
    </Link>
  );

  return (
    <>
      <PageHeader title="계획" sub="가족이 매달 내야 하는 돈">
        <Link href="/plan/categories" className="icon-btn" aria-label="계획 분류 편집" title="계획 분류 편집"><IconFolder /></Link>
        <Link href="/plan/new" className="icon-btn" aria-label="계획 추가" title="계획 추가"><IconPlus /></Link>
      </PageHeader>

      <div className="card hero section">
        <div className="big">{won(total)}</div>
        {total > 0 ? (
          <>
            <div className="plan-bar" role="img" aria-label={cats.map((c) => `${c.name} ${pct(c.sum, total)}%`).join(", ")}>
              {cats.map((c) => (
                <span key={c.key || "none"} style={{ width: `${(c.sum / total) * 100}%`, background: c.color }}>
                  {pct(c.sum, total) >= 8 && `${pct(c.sum, total)}%`}
                </span>
              ))}
            </div>
            <div className="legend" style={{ marginTop: 10, flexWrap: "wrap" }}>
              {cats.map((c) => (
                <span key={c.key || "none"}><i className="dot" style={{ background: c.color }} />{c.name} {shortWon(c.sum)} · {pct(c.sum, total)}%</span>
              ))}
            </div>
            {barPeople.length > 1 && (
              <>
                <div className="label" style={{ marginTop: 14 }}>사람별</div>
                <div className="plan-bar sm" role="img" aria-label={barPeople.map((x) => `${x.name} ${pct(x.sum, total)}%`).join(", ")}>
                  {barPeople.map((x) => (
                    <span key={x.key || "shared"} style={{ width: `${(x.sum / total) * 100}%`, background: x.color }}>
                      {pct(x.sum, total) >= 10 && `${x.name} ${pct(x.sum, total)}%`}
                    </span>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <div className="muted" style={{ marginTop: 6 }}>오른쪽 위 ＋ 를 눌러 첫 계획을 만들어 보세요.</div>
        )}
      </div>

      {/* 사람 탭: 고른 사람의 계획만 보여서 휴대폰에서도 짧게 */}
      {tabs.length > 1 && (
        <div className="segmented section" role="tablist">
          {tabs.map((x) => (
            <Link key={tabKey(x.key)} href={`/plan?who=${tabKey(x.key)}`} scroll={false} role="tab"
              aria-selected={x === sel} className={x === sel ? "active" : ""}>
              {x.name}
            </Link>
          ))}
        </div>
      )}

      {sel && (
        <>
          <section className="section">
            <div className="section-title"><span><i className="dot" style={{ background: sel.color, marginRight: 6 }} />{sel.name} · 월 {won(sel.sum)}{total > 0 && ` (${pct(sel.sum, total)}%)`}</span></div>
            {sel.list.length > 0 ? grouped(sel.list, sel.sum, sel.color) : <div className="list"><div className="empty" style={{ padding: 16 }}>이번 달에 낼 계획이 없어요.</div></div>}
          </section>

          {sel.upcoming.length > 0 && (
            <section className="section">
              <div className="section-title"><span>예정된 계획</span></div>
              {grouped(sel.upcoming, 0)}
            </section>
          )}
          {sel.ended.length > 0 && (
            <details className="section">
              <summary className="section-title" style={{ cursor: "pointer" }}><span>끝난 계획 {sel.ended.length}개</span></summary>
              {grouped(sel.ended, 0)}
            </details>
          )}
        </>
      )}

      <Link href="/plan/new" className="btn secondary" style={{ marginTop: 8 }}>+ 계획 추가</Link>
    </>
  );
}
