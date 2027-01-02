// 내역 목록 (날짜별로 묶어서 보여줌)
import { soft, tintBg } from "@/lib/colors";
import type { Tx } from "@/lib/data";
import type { CategoryTree } from "@/lib/categories";
import { dayLabel } from "@/lib/format";
import { delta, type Flow } from "@/lib/running";
import { IconRepeat } from "./icons";
import SwipeRow from "./swipe-row";

export default function TxList({
  txs,
  tree,
  accountName,
  memberName,
  groupByDay = true,
  flow,
  empty = "내역이 없어요.",
}: {
  txs: Tx[];
  tree: CategoryTree;
  accountName: Map<string, string>;
  memberName: Map<string, string>;
  groupByDay?: boolean;
  flow?: Flow; // 한 계좌의 내역일 때: 금액 아래에 그때 잔액 표시
  empty?: string;
}) {
  if (txs.length === 0) return <div className="list"><div className="empty">{empty}</div></div>;

  const groups: [string, Tx[]][] = [];
  for (const t of txs) {
    const key = groupByDay ? t.date : "";
    const last = groups[groups.length - 1];
    if (last && last[0] === key) last[1].push(t);
    else groups.push([key, [t]]);
  }

  return (
    <>
      {groups.map(([day, list]) => {
        const net = list.reduce((s, t) => s + (t.type === "income" ? t.amount : t.type === "expense" ? -t.amount : 0), 0);
        return (
          <div className="section" key={day || "all"}>
            {groupByDay && (
              <div className="day-head">
                <span>{dayLabel(day)}</span>
                {net !== 0 && <span>{net > 0 ? "+" : "-"}{Math.abs(net).toLocaleString("ko-KR")}</span>}
              </div>
            )}
            <div className="list">
              {list.map((t) => <TxRow key={t.id} t={t} tree={tree} accountName={accountName} memberName={memberName} showDate={!groupByDay} flow={flow} />)}
            </div>
          </div>
        );
      })}
    </>
  );
}

function TxRow({ t, tree, accountName, memberName, showDate, flow }: {
  t: Tx; tree: CategoryTree; accountName: Map<string, string>; memberName: Map<string, string>; showDate: boolean; flow?: Flow;
}) {
  const major = t.type === "transfer" ? null : tree.majorOf(t.category_id);
  const cat = t.category_id ? tree.byId.get(t.category_id) : undefined;
  const icon = t.type === "transfer" ? "🔁" : major?.icon || (t.type === "income" ? "💰" : "🧾");
  const color = t.type === "transfer" ? "#8E8E93" : major?.color ?? "#8E8E93";
  const catText = t.type === "transfer" ? "이체" : tree.label(t.category_id);
  const title = t.memo || (t.type === "transfer" ? `${accountName.get(t.account_id) ?? "?"} → ${accountName.get(t.to_account_id ?? "") ?? "?"}` : cat?.name ?? "미분류");
  const acc = t.type === "transfer"
    ? `${accountName.get(t.account_id) ?? "?"} → ${accountName.get(t.to_account_id ?? "") ?? "?"}`
    : accountName.get(t.account_id) ?? "";
  // 한 계좌에서 볼 때는 이체도 들어온 돈(+)·나간 돈(-)이 정해짐
  const sign = t.type === "income" ? "+" : t.type === "expense" ? "-" : flow ? (delta(t, flow.accountId) > 0 ? "+" : "-") : "";
  const after = flow?.after.get(t.id);

  return (
    <SwipeRow id={t.id} month={t.date.slice(0, 7)} label={`${title} ${t.amount.toLocaleString("ko-KR")}원`}>
      <span className="ico" style={{ background: tintBg(color) }}>{icon}</span>
      <div className="cell-main">
        <div className="cell-title">
          {title}
          {t.recurring_id && <IconRepeat className="inline-ico" />}
        </div>
        <div className="cell-sub">
          {showDate && `${t.date.slice(2).replace(/-/g, ".")} · `}
          {t.type === "transfer" ? (t.memo ? acc : "이체") : `${catText} · ${acc}`}
          {memberName.size > 1 && ` · ${memberName.get(t.created_by) ?? ""}`}
        </div>
      </div>
      <span className={`cell-value ${t.type}`}>
        {sign}{t.amount.toLocaleString("ko-KR")}
        {after !== undefined && <div className="cell-sub">잔액 {after.toLocaleString("ko-KR")}</div>}
      </span>
    </SwipeRow>
  );
}
