// 계좌 간 금액 이전
import { requireHousehold } from "@/lib/household";
import { loadAccountsLite, UUID } from "@/lib/data";
import { todayKST } from "@/lib/format";
import PageHeader from "@/components/page-header";
import TransferForm from "./transfer-form";

export default async function TransferPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { from, to } = await searchParams;
  const { supabase, householdId } = await requireHousehold();
  const accounts = (await loadAccountsLite(supabase, householdId)).filter((a) => !a.archived_at);
  const ok = (id?: string) => (UUID.test(id ?? "") && accounts.some((a) => a.id === id) ? id : undefined);

  return (
    <div className="narrow">
      <PageHeader title="계좌 간 이체" back="/assets" backLabel="자산" refresh={false} />
      {accounts.length < 2 ? (
        <div className="card muted">계좌가 2개 이상 있어야 옮길 수 있어요.</div>
      ) : (
        <TransferForm accounts={accounts} today={todayKST()} from={ok(from)} to={ok(to)} />
      )}
    </div>
  );
}
