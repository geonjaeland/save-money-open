// 자산 분류 편집: 대분류(은행·카드·저축·투자·대출·현금) → 소분류, 분류마다 안에 든 계좌·카드 보기·추가·수정·삭제
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { loadAssets, KINDS, kindInfo, type AccountRow } from "@/lib/assets";
import { won } from "@/lib/format";
import PageHeader from "@/components/page-header";
import TreeEditor, { AddMajorForm, type TreeMajor } from "@/components/tree-editor";
import { groupAddSub, groupAddMajor, groupUpdate, deleteGroup, moveGroup } from "../actions";

export default async function AssetGroupsPage() {
  const { supabase, householdId } = await requireHousehold();
  const { groups, accounts } = await loadAssets(supabase, householdId);
  const active = accounts.filter((a) => !a.archived_at);
  const inGroup = (id: string) => active.filter((a) => a.group_id === id);
  const countIn = (id: string) => inGroup(id).length;

  // 분류 안의 계좌 목록 + 추가 링크
  const accountList = (groupId: string, list: AccountRow[], deep: boolean) => (
    <>
      {list.map((a) => (
        <div key={a.id} className="cell indent" style={deep ? { paddingLeft: 76 } : undefined}>
          <span className="cell-main">
            <Link href={`/assets/${a.id}`} className="cell-title" style={{ color: "var(--label)" }}>{a.name}</Link>
            {a.note && <div className="cell-sub">{a.note}</div>}
          </span>
          <span className={`cell-value${a.balance < 0 ? " expense" : ""}`} style={{ fontSize: 14 }}>{won(a.balance)}</span>
          <Link href={`/assets/${a.id}/edit?from=groups`} className="text-btn">수정</Link>
        </div>
      ))}
      <Link href={`/assets/new?group=${groupId}`} className="cell indent" style={deep ? { paddingLeft: 76 } : undefined}>
        <span style={{ color: "var(--tint)", fontSize: 15 }}>+ 계좌·카드 추가</span>
      </Link>
    </>
  );

  const majors: TreeMajor[] = groups.filter((g) => !g.parent_id).map((m) => {
    const k = kindInfo(m.kind);
    const subs = groups.filter((g) => g.parent_id === m.id);
    const total = countIn(m.id) + subs.reduce((s, g) => s + countIn(g.id), 0);
    const direct = inGroup(m.id);
    return {
      id: m.id,
      name: m.name,
      icon: k.icon,
      color: k.color,
      note: `${k.label} · 계좌 ${total}개`,
      confirm: `'${m.name}' 대분류와 그 소분류를 모두 삭제할까요?\n\n안에 있던 계좌 ${total}개는 같은 종류의 다른 대분류로 옮겨져요. (계좌와 내역은 지워지지 않아요)`,
      // 소분류가 없으면 대분류 바로 아래에 추가 링크, 있으면 대분류에 직접 든 계좌만
      extra: subs.length === 0 ? accountList(m.id, direct, false) : direct.length > 0 ? direct.map((a) => (
        <div key={a.id} className="cell indent">
          <span className="cell-main"><Link href={`/assets/${a.id}`} className="cell-title" style={{ color: "var(--label)" }}>{a.name}</Link></span>
          <span className={`cell-value${a.balance < 0 ? " expense" : ""}`} style={{ fontSize: 14 }}>{won(a.balance)}</span>
          <Link href={`/assets/${a.id}/edit?from=groups`} className="text-btn">수정</Link>
        </div>
      )) : null,
      subs: subs.map((s) => ({
        id: s.id,
        name: s.name,
        note: `계좌 ${countIn(s.id)}개`,
        confirm: `'${s.name}' 소분류를 삭제할까요?\n\n안에 있던 계좌 ${countIn(s.id)}개는 '${m.name}'(으)로 옮겨져요.`,
        extra: accountList(s.id, inGroup(s.id), true),
      })),
    };
  });

  return (
    <div className="narrow">
      <PageHeader title="자산 분류" back="/assets" backLabel="자산" refresh={false} />
      <p className="section-foot" style={{ padding: "0 4px 14px" }}>
        분류마다 안에 든 계좌·카드가 보여요. ‘수정’에서 이름을 바꾸거나 삭제할 수 있어요. 카드·대출은 부채로 계산돼요.
      </p>
      <TreeEditor majors={majors} styled={false} actions={{ addSub: groupAddSub, update: groupUpdate, remove: deleteGroup, move: moveGroup }} />
      <AddMajorForm add={groupAddMajor} styled={false} kinds={KINDS.map((k) => ({ value: k.kind, label: `${k.icon} ${k.label}` }))} />
    </div>
  );
}
