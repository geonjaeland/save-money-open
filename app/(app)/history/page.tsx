// 내역: 월별 목록 + 종류/대분류/결제수단 거르기
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { pickMonth, monthRange, monthLabel, won } from "@/lib/format";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite, fetchAll, TX_COLUMNS, UUID, type Tx } from "@/lib/data";
import { loadFlow } from "@/lib/running";
import PageHeader from "@/components/page-header";
import TxList from "@/components/tx-list";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";

type SP = { month?: string; type?: string; cat?: string; acc?: string };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const month = pickMonth(sp.month);
  const { start, end, prev, next } = monthRange(month);
  const type = ["income", "expense", "transfer"].includes(sp.type ?? "") ? sp.type! : "";
  const cat = sp.cat === "none" || UUID.test(sp.cat ?? "") ? sp.cat! : "";
  const acc = UUID.test(sp.acc ?? "") ? sp.acc! : "";

  const { supabase, householdId, members } = await requireHousehold();
  const [tree, accounts] = await Promise.all([loadCategories(supabase, householdId), loadAccountsLite(supabase, householdId)]);

  const [flow, txs] = await Promise.all([
    acc ? loadFlow(supabase, householdId, acc, start) : undefined, // 결제수단 하나를 골랐을 때만 내역별 잔액
    fetchAll<Tx>((from, to) => {
      let q = supabase.from("transactions").select(TX_COLUMNS).eq("household_id", householdId).gte("date", start).lt("date", end);
      if (type) q = q.eq("type", type);
      if (acc) q = q.or(`account_id.eq.${acc},to_account_id.eq.${acc}`);
      if (cat === "none") q = q.is("category_id", null).neq("type", "transfer");
      else if (cat) q = q.in("category_id", [cat, ...tree.subsOf(cat).map((c) => c.id)]);
      return q.order("date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to);
    }),
  ]);

  const income = txs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = txs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const merged = { month, type, cat, acc, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/history?${p}`;
  };
  const catMajor = cat && cat !== "none" ? tree.byId.get(cat) : undefined;
  const majorsForType = type === "income" ? tree.majors("income") : type === "expense" ? tree.majors("expense") : [...tree.majors("expense"), ...tree.majors("income")];
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const memberName = new Map(members.map((m) => [m.user_id, m.nickname]));

  return (
    <>
      <PageHeader title="내역" sub={monthLabel(month)}>
        <Link href={qs({ month: prev })} className="icon-btn" aria-label="이전 달"><IconChevronLeft /></Link>
        <Link href={qs({ month: next })} className="icon-btn" aria-label="다음 달"><IconChevronRight /></Link>
      </PageHeader>

      <div className="filters">
        <div className="segmented">
          {([["", "전체"], ["expense", "지출"], ["income", "수입"], ["transfer", "이체"]] as const).map(([v, l]) => (
            <Link key={v} href={qs({ type: v, cat: "" })} className={type === v ? "active" : ""}>{l}</Link>
          ))}
        </div>
        {type !== "transfer" && (
          <div className="chips scroll">
            <Link href={qs({ cat: "" })} className={`chip sm${!cat ? " active" : ""}`}>모든 분류</Link>
            {majorsForType.map((c) => (
              <Link key={c.id} href={qs({ cat: c.id })} className={`chip sm${cat === c.id ? " active" : ""}`}>{c.icon} {c.name}</Link>
            ))}
            <Link href={qs({ cat: "none" })} className={`chip sm${cat === "none" ? " active" : ""}`}>미분류</Link>
          </div>
        )}
        <div className="chips scroll">
          <Link href={qs({ acc: "" })} className={`chip sm${!acc ? " active" : ""}`}>모든 결제수단</Link>
          {accounts.filter((a) => !a.archived_at || a.id === acc).map((a) => (
            <Link key={a.id} href={qs({ acc: a.id })} className={`chip sm${acc === a.id ? " active" : ""}`}>{a.name}</Link>
          ))}
        </div>
      </div>

      <div className="stats" style={{ marginBottom: 20 }}>
        <div className="stat"><div className="label">수입</div><div className="value income">{won(income)}</div></div>
        <div className="stat"><div className="label">지출</div><div className="value expense">{won(expense)}</div></div>
        <div className="stat"><div className="label">건수</div><div className="value">{txs.length}건</div></div>
      </div>

      {catMajor && tree.subsOf(catMajor.id).length > 0 && (
        <div className="section">
          <div className="section-title"><span>{catMajor.icon} {catMajor.name} 소분류</span></div>
          <div className="list">
            {[catMajor, ...tree.subsOf(catMajor.id)].map((c) => {
              const sum = txs.filter((t) => t.category_id === c.id && t.type !== "transfer").reduce((s, t) => s + t.amount, 0);
              if (!sum) return null;
              return (
                <div key={c.id} className="cell">
                  <span className="cell-main"><div className="cell-title">{c.id === catMajor.id ? "(소분류 없음)" : c.name}</div></span>
                  <span className="cell-value">{won(sum)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <TxList txs={txs} tree={tree} accountName={accountName} memberName={memberName} flow={flow} empty="조건에 맞는 내역이 없어요." />
    </>
  );
}
