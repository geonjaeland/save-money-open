import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { todayKST } from "@/lib/format";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite } from "@/lib/data";
import { loadMemos } from "@/lib/memos";
import PageHeader from "@/components/page-header";
import TransactionForm from "./transaction-form";

export default async function NewTransactionPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const { supabase, householdId } = await requireHousehold();
  const [tree, accounts, memos] = await Promise.all([
    loadCategories(supabase, householdId), loadAccountsLite(supabase, householdId), loadMemos(supabase, householdId),
  ]);
  const active = accounts.filter((a) => !a.archived_at);

  return (
    <div className="narrow">
      <PageHeader title="내역 추가" back="/" backLabel="닫기" refresh={false}>
        {active.length > 0 && <Link href="/import" className="btn sm secondary">카드 내역 붙여넣기</Link>}
      </PageHeader>
      {active.length === 0 ? (
        <div className="card muted">
          결제수단이 없어요. <Link href="/assets/new">자산 화면</Link>에서 먼저 추가해 주세요.
        </div>
      ) : (
        <TransactionForm
          categories={tree.all}
          accounts={accounts}
          today={todayKST()}
          memos={memos}
          defaultType={type === "income" || type === "transfer" ? type : "expense"}
        />
      )}
    </div>
  );
}
