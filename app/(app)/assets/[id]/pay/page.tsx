// 신용카드 대금결제: 통장 → 카드 이체, 남은 금액은 카드할인 처리 선택
import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { loadAccountsLite, UUID } from "@/lib/data";
import { cardMonthly } from "@/lib/card";
import { todayKST } from "@/lib/format";
import PageHeader from "@/components/page-header";
import PayForm, { type BillInfo } from "./pay-form";

export default async function PayCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, householdId } = await requireHousehold();
  const accounts = await loadAccountsLite(supabase, householdId);
  const card = accounts.find((a) => a.id === id);
  if (!card || card.type !== "card") notFound();

  const today = todayKST();
  const thisMonth = today.slice(0, 7);
  // 이번 달 포함 7개월 → 청구 달은 지난달부터 6개월 (각 달의 '이미 낸 금액' = 다음 달에 낸 카드값)
  const { months, byCard } = await cardMonthly(supabase, householdId, [id], thisMonth, 7);
  const m = byCard.get(id)!;
  const bills: BillInfo[] = months.slice(1).map((month, i) => {
    const b = m.get(month)!;
    const next = m.get(months[i])!; // months 는 최근 달부터
    return { month, billed: b.billed, paid: next.paid, spent: b.spent, refund: b.refund, prepaid: b.prepaid };
  });
  // 이번 달 사용분도 미리 낼 수 있게 맨 뒤에
  const cur = m.get(thisMonth)!;
  bills.push({ month: thisMonth, billed: cur.billed, paid: 0, spent: cur.spent, refund: cur.refund, prepaid: cur.prepaid });

  const payFrom = accounts.filter((a) => !a.archived_at && a.id !== id && !["card", "loan"].includes(a.type));

  return (
    <div className="narrow">
      <PageHeader title="대금결제" sub={card.name} back={`/assets/${id}`} backLabel={card.name} refresh={false} />
      <PayForm cardId={id} cardName={card.name} bills={bills} accounts={payFrom} today={today} />
    </div>
  );
}
