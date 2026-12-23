// 검색: 메모 · 분류 이름 · 결제수단 이름 · 금액
import { requireHousehold } from "@/lib/household";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite, safeSearchTerm, TX_COLUMNS, type Tx } from "@/lib/data";
import { won } from "@/lib/format";
import PageHeader from "@/components/page-header";
import TxList from "@/components/tx-list";
import { IconSearch } from "@/components/icons";

const LIMIT = 300;

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q: raw = "" } = await searchParams;
  const q = safeSearchTerm(raw);
  const { supabase, householdId, members } = await requireHousehold();
  const [tree, accounts] = await Promise.all([loadCategories(supabase, householdId), loadAccountsLite(supabase, householdId)]);

  let txs: Tx[] = [];
  if (q) {
    const lower = q.toLowerCase();
    // 이름이 맞는 분류 (대분류가 맞으면 그 소분류까지)
    const catIds = new Set<string>();
    for (const c of tree.all) {
      if (c.name.toLowerCase().includes(lower)) {
        catIds.add(c.id);
        if (!c.parent_id) tree.subsOf(c.id).forEach((s) => catIds.add(s.id));
      }
    }
    const accIds = accounts.filter((a) => a.name.toLowerCase().includes(lower)).map((a) => a.id);
    const amount = Number(q.replace(/[,원\s]/g, ""));

    const ors = [`memo.ilike.*${q}*`];
    if (catIds.size) ors.push(`category_id.in.(${[...catIds].join(",")})`);
    if (accIds.length) ors.push(`account_id.in.(${accIds.join(",")})`, `to_account_id.in.(${accIds.join(",")})`);
    if (Number.isSafeInteger(amount) && amount > 0) ors.push(`amount.eq.${amount}`);

    const { data } = await supabase
      .from("transactions").select(TX_COLUMNS).eq("household_id", householdId).or(ors.join(","))
      .order("date", { ascending: false }).order("created_at", { ascending: false }).limit(LIMIT);
    txs = (data ?? []) as Tx[];
  }

  const expense = txs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const income = txs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const memberName = new Map(members.map((m) => [m.user_id, m.nickname]));

  return (
    <>
      <PageHeader title="검색" back="/" backLabel="홈" refresh={false} />
      <form action="/search" className="search" role="search">
        <IconSearch />
        <input name="q" type="search" defaultValue={raw} placeholder="메모, 분류, 결제수단, 금액" autoFocus={!q} enterKeyHint="search" autoComplete="off" />
      </form>

      {q && (
        <p className="muted" style={{ margin: "0 4px 14px" }}>
          ‘{q}’ {txs.length >= LIMIT ? `최근 ${LIMIT}건` : `${txs.length}건`}
          {expense > 0 && ` · 지출 ${won(expense)}`}
          {income > 0 && ` · 수입 ${won(income)}`}
        </p>
      )}
      {q ? (
        <TxList txs={txs} tree={tree} accountName={accountName} memberName={memberName} empty="찾는 내역이 없어요." />
      ) : (
        <div className="empty">메모, 분류 이름(예: 외식), 결제수단 이름, 금액으로 찾을 수 있어요.</div>
      )}
    </>
  );
}
