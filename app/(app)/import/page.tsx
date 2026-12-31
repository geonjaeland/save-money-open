// 카드 내역 붙여넣기: 카드 앱에서 복사한 이용내역을 확인하고 한꺼번에 저장
import { requireHousehold } from "@/lib/household";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite } from "@/lib/data";
import PageHeader from "@/components/page-header";
import ImportForm from "./import-form";

export default async function ImportPage() {
  const { supabase, householdId } = await requireHousehold();
  const [tree, accounts] = await Promise.all([loadCategories(supabase, householdId), loadAccountsLite(supabase, householdId)]);
  return (
    <div className="narrow">
      <PageHeader title="카드 내역 붙여넣기" back="/new" backLabel="내역 추가" refresh={false} />
      <ImportForm categories={tree.all.filter((c) => c.type === "expense")} accounts={accounts.filter((a) => !a.archived_at)} />
    </div>
  );
}
