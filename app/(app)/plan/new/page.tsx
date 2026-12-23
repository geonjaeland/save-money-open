import { requireHousehold } from "@/lib/household";
import { todayKST } from "@/lib/format";
import { loadPlanCategories, categoryOptions } from "@/lib/plans";
import PageHeader from "@/components/page-header";
import PlanForm from "../plan-form";

export default async function NewPlanPage() {
  const { supabase, householdId, members } = await requireHousehold();
  const categoryOpts = categoryOptions(await loadPlanCategories(supabase, householdId));
  return (
    <div className="narrow">
      <PageHeader title="계획 추가" back="/plan" backLabel="계획" refresh={false} />
      <PlanForm members={members} categories={categoryOpts} thisMonth={todayKST().slice(0, 7)} />
    </div>
  );
}
