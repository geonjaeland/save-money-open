import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite, UUID } from "@/lib/data";
import { todayKST } from "@/lib/format";
import PageHeader from "@/components/page-header";
import RecurringForm from "../recurring-form";

export default async function NewRecurringPage({ searchParams }: { searchParams: Promise<{ type?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const { supabase, householdId } = await requireHousehold();
  const [tree, accounts] = await Promise.all([loadCategories(supabase, householdId), loadAccountsLite(supabase, householdId)]);
  const type = sp.type === "income" || sp.type === "transfer" ? sp.type : "expense";
  const ok = (id?: string) => (UUID.test(id ?? "") && accounts.some((a) => a.id === id && !a.archived_at) ? id : undefined);

  return (
    <div className="narrow">
      <PageHeader title="반복 내역 추가" back="/recurring" backLabel="반복" refresh={false} />
      {accounts.filter((a) => !a.archived_at).length === 0 ? (
        <div className="card muted">계좌가 없어요. <Link href="/assets/new">자산</Link>에서 먼저 추가해 주세요.</div>
      ) : (
        <RecurringForm categories={tree.all} accounts={accounts} thisMonth={todayKST().slice(0, 7)} preset={{ type, from: ok(sp.from), to: ok(sp.to) }} />
      )}
    </div>
  );
}
