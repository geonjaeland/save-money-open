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
  const uses = `account_id.eq.${id},to_account_id.eq.${id}`;
  const [{ groups, accounts }, { count, error: countError }, { data: rules, error: rulesError }] = await Promise.all([
    loadAssets(supabase, householdId),
    supabase.from("transactions").select("id", { count: "exact", head: true }).eq("household_id", householdId).or(uses),
    supabase.from("recurring_rules").select("id, type, amount, memo, active").eq("household_id", householdId).or(uses).order("day_of_month"),
  ]);
  // 삭제 안내가 틀리지 않도록, 못 불러오면 화면을 열지 않음
  if (countError || rulesError) throw new Error((countError ?? rulesError)!.message);
  const typeLabel: Record<string, string> = { income: "반복 수입", expense: "반복 지출", transfer: "자동 이체" };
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
      <DeleteAccountButton id={a.id} name={a.name} archived={!!a.archived_at} balance={a.balance} txCount={count ?? 0}
        rules={(rules ?? []).map((r) => ({ id: r.id, name: r.memo || typeLabel[r.type], amount: r.amount, active: r.active }))} />
    </div>
  );
}
