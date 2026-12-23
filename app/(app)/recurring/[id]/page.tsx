import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite, UUID } from "@/lib/data";
import { todayKST } from "@/lib/format";
import PageHeader from "@/components/page-header";
import RecurringForm, { type RecurringInitial } from "../recurring-form";

export default async function EditRecurringPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, householdId } = await requireHousehold();
  const [{ data: rule }, tree, accounts, { count }] = await Promise.all([
    supabase.from("recurring_rules")
      .select("id, type, amount, account_id, to_account_id, category_id, memo, day_of_month, start_month, end_month, active, last_month")
      .eq("household_id", householdId).eq("id", id).maybeSingle(),
    loadCategories(supabase, householdId),
    loadAccountsLite(supabase, householdId),
    supabase.from("transactions").select("id", { count: "exact", head: true }).eq("household_id", householdId).eq("recurring_id", id),
  ]);
  if (!rule) notFound();

  return (
    <div className="narrow">
      <PageHeader title="반복 내역 수정" sub={`지금까지 ${count ?? 0}번 기록됨`} back="/recurring" backLabel="반복" refresh={false} />
      <RecurringForm categories={tree.all} accounts={accounts} thisMonth={todayKST().slice(0, 7)} initial={rule as RecurringInitial} />
    </div>
  );
}
