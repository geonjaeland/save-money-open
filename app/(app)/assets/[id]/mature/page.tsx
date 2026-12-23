// 만기 처리: 이자 → 이체/사용 → 메모 남기고 숨기기
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { loadAssets, ddayLabel } from "@/lib/assets";
import { loadCategories } from "@/lib/categories";
import { loadAccountsLite, UUID } from "@/lib/data";
import { todayKST } from "@/lib/format";
import PageHeader from "@/components/page-header";
import MatureForm from "./mature-form";

export default async function MaturePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, householdId } = await requireHousehold();
  const [{ accounts }, tree, lite] = await Promise.all([
    loadAssets(supabase, householdId),
    loadCategories(supabase, householdId),
    loadAccountsLite(supabase, householdId),
  ]);
  const a = accounts.find((x) => x.id === id);
  if (!a) notFound();
  const today = todayKST();

  if (a.archived_at) {
    return (
      <div className="narrow">
        <PageHeader title="만기 처리" back={`/assets/${id}`} backLabel={a.name} refresh={false} />
        <div className="card">이미 정리된 계좌예요.{a.note && <div className="note-box">📝 {a.note}</div>}</div>
      </div>
    );
  }

  const interestCat = tree.majors("income").find((c) => c.name.includes("금융"))?.id ?? "";

  return (
    <div className="narrow">
      <PageHeader
        title="만기 처리"
        sub={`${a.name}${a.maturity_date ? ` · 만기 ${a.maturity_date} (${ddayLabel(a.maturity_date, today)})` : ""}`}
        back={`/assets/${id}`}
        backLabel={a.name}
        refresh={false}
      />
      {a.balance < 0 ? (
        <div className="card">잔액이 마이너스인 계좌는 만기 처리할 수 없어요. <Link href={`/assets/${id}`}>돌아가기</Link></div>
      ) : (
        <MatureForm
          id={a.id}
          name={a.name}
          balance={a.balance}
          today={today}
          accounts={lite.filter((x) => !x.archived_at && x.id !== a.id)}
          categories={tree.all}
          defaultInterestCat={interestCat}
        />
      )}
    </div>
  );
}
