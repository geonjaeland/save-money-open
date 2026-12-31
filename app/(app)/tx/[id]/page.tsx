// 내역 수정/삭제 (목록에서 내역을 누르면 이 화면으로)
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { todayKST } from "@/lib/format";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite, UUID } from "@/lib/data";
import { loadMemos } from "@/lib/memos";
import PageHeader from "@/components/page-header";
import TransactionForm, { type InitialTx } from "@/app/(app)/new/transaction-form";

export default async function EditTransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { supabase, householdId, members } = await requireHousehold();

  const [{ data: tx }, tree, accounts, memos] = await Promise.all([
    supabase
      .from("transactions")
      .select("id, type, amount, date, account_id, to_account_id, category_id, memo, created_by, created_at, recurring_id")
      .eq("household_id", householdId)
      .eq("id", id)
      .maybeSingle(),
    loadCategories(supabase, householdId),
    loadAccountsLite(supabase, householdId),
    loadMemos(supabase, householdId),
  ]);
  if (!tx) notFound();

  const writer = members.find((m) => m.user_id === tx.created_by)?.nickname ?? "알 수 없음";
  const createdAt = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(tx.created_at));

  return (
    <div className="narrow">
      <PageHeader title="내역 수정" back={`/history?month=${tx.date.slice(0, 7)}`} backLabel="내역" refresh={false} />
      <p className="muted" style={{ margin: "-6px 4px 14px" }}>
        {writer} 님이 {createdAt}에 기록
        {tx.recurring_id && <> · <Link href={`/recurring/${tx.recurring_id}`}>반복 내역에서 자동 기록</Link></>}
      </p>
      <TransactionForm categories={tree.all} accounts={accounts} today={todayKST()} memos={memos} initial={tx as unknown as InitialTx} />
    </div>
  );
}
