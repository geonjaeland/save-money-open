// 계획 항목 상세: 입금 계좌 바로 복사 + 수정·삭제
import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { UUID } from "@/lib/data";
import { won, todayKST } from "@/lib/format";
import { PLAN_COLUMNS, periodLabel, planStatus, loadPlanCategories, categoryOptions, type Plan } from "@/lib/plans";
import PageHeader from "@/components/page-header";
import CopyButton from "../copy-button";
import PlanForm from "../plan-form";

export default async function PlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, householdId, members } = await requireHousehold();
  const [{ data }, tree] = await Promise.all([
    supabase.from("plans").select(PLAN_COLUMNS).eq("household_id", householdId).eq("id", id).maybeSingle(),
    loadPlanCategories(supabase, householdId),
  ]);
  const categoryOpts = categoryOptions(tree);
  if (!data) notFound();
  const p = data as Plan;
  const month = todayKST().slice(0, 7);
  const who = p.member_id ? members.find((m) => m.user_id === p.member_id)?.nickname ?? "알 수 없음" : "공동";
  const status = planStatus(p, month);
  const accountLine = [p.bank, p.account_number, p.holder].filter(Boolean).join(" ");

  return (
    <div className="narrow">
      <PageHeader title={p.name} sub={`${who} · ${tree.label(p.category_id)} · ${status === "ended" ? "끝남" : status === "upcoming" ? "예정" : "진행 중"}`} back="/plan" backLabel="계획" refresh={false} />

      <div className="card hero section">
        <div className="label">매달 {p.pay_day ? (p.pay_day === 31 ? "말일" : `${p.pay_day}일`) : ""} 내는 금액</div>
        <div className="big">{won(p.amount)}</div>
        <div className="muted">{periodLabel(p, month)}</div>
        {p.memo && <div className="note-box">📝 {p.memo}</div>}
      </div>

      <div className="section-title"><span>입금 계좌</span></div>
      {accountLine ? (
        <div className="list section">
          {p.bank && (
            <div className="cell"><span className="cell-main"><div className="cell-sub">은행</div><div className="cell-title">{p.bank}</div></span></div>
          )}
          {p.account_number && (
            <div className="cell">
              <span className="cell-main"><div className="cell-sub">계좌번호</div><div className="cell-title" style={{ fontVariantNumeric: "tabular-nums" }}>{p.account_number}</div></span>
              <CopyButton text={p.account_number.replace(/[^0-9]/g, "") || p.account_number} label="계좌번호 복사" />
            </div>
          )}
          {p.holder && (
            <div className="cell"><span className="cell-main"><div className="cell-sub">예금주</div><div className="cell-title">{p.holder}</div></span></div>
          )}
          <div className="cell">
            <span className="cell-main"><div className="cell-sub">금액</div><div className="cell-title">{won(p.amount)}</div></span>
            <CopyButton text={String(p.amount)} label="금액 복사" />
          </div>
          <div className="cell">
            <span className="cell-main"><div className="cell-sub">한 번에</div><div className="cell-title" style={{ fontSize: 14 }}>{accountLine}</div></span>
            <CopyButton text={accountLine} label="전체 복사" />
          </div>
        </div>
      ) : (
        <p className="section-foot" style={{ paddingTop: 0 }}>아래에서 입금 계좌를 적어 두면 여기서 바로 복사할 수 있어요.</p>
      )}

      <div className="section-title" style={{ marginTop: 8 }}><span>수정</span></div>
      <PlanForm members={members} categories={categoryOpts} initial={p} thisMonth={month} />
    </div>
  );
}
