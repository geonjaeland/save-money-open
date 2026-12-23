// 계좌·카드 수정: 이름·분류·사용자·시작 잔액·메모, 삭제(내역이 있으면 숨김)
import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { loadAssets } from "@/lib/assets";
import { UUID } from "@/lib/data";
import PageHeader from "@/components/page-header";
import AccountForm from "../../account-form";
import { DeleteAccountButton } from "../../account-buttons";

export default async function EditAccountPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const { from } = await searchParams;
  if (!UUID.test(id)) notFound();
  const { supabase, householdId, members } = await requireHousehold();
  const { groups, accounts } = await loadAssets(supabase, householdId);
  const a = accounts.find((x) => x.id === id);
  if (!a) notFound();
  const back = from === "groups" ? "/assets/groups" : `/assets/${a.id}`;

  return (
    <div className="narrow">
      <PageHeader title="수정" sub={a.name} back={back} backLabel={from === "groups" ? "자산 분류" : a.name} refresh={false} />
      <AccountForm
        groups={groups}
        members={members}
        initial={{ id: a.id, name: a.name, group_id: a.group_id, type: a.type, owner_id: a.owner_id, initial_balance: a.initial_balance, note: a.note, maturity_date: a.maturity_date }}
      />
      <DeleteAccountButton id={a.id} name={a.name} archived={!!a.archived_at} />
    </div>
  );
}
