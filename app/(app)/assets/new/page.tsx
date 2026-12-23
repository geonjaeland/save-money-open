import { requireHousehold } from "@/lib/household";
import { loadAssets } from "@/lib/assets";
import { UUID } from "@/lib/data";
import PageHeader from "@/components/page-header";
import AccountForm from "../account-form";

export default async function NewAccountPage({ searchParams }: { searchParams: Promise<{ group?: string; kind?: string }> }) {
  const { group, kind } = await searchParams;
  const { supabase, householdId, members } = await requireHousehold();
  const { groups } = await loadAssets(supabase, householdId);

  let defaultGroup = UUID.test(group ?? "") && groups.some((g) => g.id === group) ? group : undefined;
  if (!defaultGroup && kind) defaultGroup = (groups.find((g) => g.kind === kind && g.parent_id) ?? groups.find((g) => g.kind === kind))?.id;
  // 대분류를 골랐으면 첫 소분류로
  if (defaultGroup && !groups.find((g) => g.id === defaultGroup)?.parent_id) {
    defaultGroup = groups.find((g) => g.parent_id === defaultGroup)?.id ?? defaultGroup;
  }

  return (
    <div className="narrow">
      <PageHeader title="계좌·카드 추가" back="/assets" backLabel="자산" refresh={false} />
      <AccountForm groups={groups} members={members} defaultGroup={defaultGroup} />
    </div>
  );
}
