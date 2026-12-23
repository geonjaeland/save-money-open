// 자산: 순자산 · 대분류(은행/카드/저축/투자/대출/현금) → 소분류 → 계좌
import { soft, tintBg } from "@/lib/colors";
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { loadAssets, assetTotals, kindInfo, ddayLabel, daysUntil, type AccountRow } from "@/lib/assets";
import { won, shortWon, todayKST } from "@/lib/format";
import PageHeader from "@/components/page-header";
import MaturityBanner from "@/components/maturity-banner";
import { IconPlus, IconSwap, IconFolder, IconChevronRight } from "@/components/icons";
import { RestoreButton } from "./account-buttons";
import { cardMonthly } from "@/lib/card";

export default async function AssetsPage() {
  const { supabase, householdId, members } = await requireHousehold();
  const { groups, accounts } = await loadAssets(supabase, householdId);
  const active = accounts.filter((a) => !a.archived_at);
  const archived = accounts.filter((a) => a.archived_at);
  const totals = assetTotals(accounts);
  const ownerName = new Map(members.map((m) => [m.user_id, m.nickname]));

  const majors = groups.filter((g) => !g.parent_id);
  const placed = new Set<string>();
  const sections = majors.map((major) => {
    const subs = groups.filter((g) => g.parent_id === major.id).map((sub) => {
      const list = active.filter((a) => a.group_id === sub.id);
      list.forEach((a) => placed.add(a.id));
      return { sub, list };
    });
    const direct = active.filter((a) => a.group_id === major.id);
    direct.forEach((a) => placed.add(a.id));
    return { major, subs, direct };
  });
  // 분류가 없는 계좌는 같은 종류의 첫 대분류에
  for (const a of active) {
    if (placed.has(a.id)) continue;
    const s = sections.find((x) => x.major.kind === a.type);
    if (s) { s.direct.push(a); placed.add(a.id); }
  }
  const orphans = active.filter((a) => !placed.has(a.id));

  const today = todayKST();
  // 신용카드: 이번 달(1일~말일) 사용액
  const cardIds = active.filter((a) => a.type === "card").map((a) => a.id);
  const { byCard } = await cardMonthly(supabase, householdId, cardIds, today.slice(0, 7), 1);
  const cardThisMonth = (id: string) => byCard.get(id)?.get(today.slice(0, 7))?.billed;
  const row = (a: AccountRow, indent: boolean) => (
    <Link key={a.id} href={`/assets/${a.id}`} className={`cell${indent ? " indent" : ""}`}>
      <span className="cell-main">
        <div className="cell-title">
          {a.name}
          {a.maturity_date && (
            <span className={`badge${daysUntil(a.maturity_date, today) <= 0 ? " due" : ""}`} style={{ marginLeft: 6 }}>
              {ddayLabel(a.maturity_date, today)}
            </span>
          )}
        </div>
        {(a.owner_id || a.note || a.type === "card") && (
          <div className="cell-sub">
            {[
              a.type === "card" && !a.archived_at ? `이번 달 사용 ${won(cardThisMonth(a.id) ?? 0)}` : "",
              a.owner_id ? ownerName.get(a.owner_id) : "",
              a.note,
            ].filter(Boolean).join(" · ")}
          </div>
        )}
      </span>
      <span className={`cell-value${a.balance < 0 ? " expense" : ""}`}>{won(a.balance)}</span>
      <IconChevronRight className="chev" />
    </Link>
  );

  return (
    <>
      <PageHeader title="자산">
        <Link href="/assets/transfer" className="icon-btn" aria-label="계좌 간 이체" title="계좌 간 이체"><IconSwap /></Link>
        <Link href="/assets/groups" className="icon-btn" aria-label="자산 분류 편집" title="자산 분류 편집"><IconFolder /></Link>
        <Link href="/assets/new" className="icon-btn" aria-label="계좌·카드 추가" title="계좌·카드 추가"><IconPlus /></Link>
      </PageHeader>

      <div className="card hero" style={{ marginBottom: 12 }}>
        <div className="label">순자산</div>
        <div className={`big${totals.net < 0 ? " expense" : ""}`}>{won(totals.net)}</div>
        <div className="row" style={{ marginTop: 10 }}>
          <span className="muted">자산 <strong className="income">{shortWon(totals.assets)}</strong></span>
          <span className="muted">부채 <strong className="expense">{shortWon(totals.debts)}</strong></span>
          <Link href="/assets/transfer" className="btn sm secondary">이체하기</Link>
        </div>
      </div>

      <div style={{ marginTop: 20 }}><MaturityBanner accounts={accounts} today={today} /></div>

      {(() => {
        const cards = sections.map(({ major, subs, direct }) => {
          const k = kindInfo(major.kind);
          const all = [...direct, ...subs.flatMap((s) => s.list)];
          const total = all.reduce((s, a) => s + a.balance, 0);
          return (
            <section key={major.id} className="section">
              <div className="section-title">
                <span>{k.icon} {major.name} · {won(total)}</span>              </div>
              <div className="list">
                {all.length === 0 && <div className="empty" style={{ padding: 16 }}>아직 없어요</div>}
                {direct.map((a) => row(a, false))}
                {subs.filter((s) => s.list.length > 0).map(({ sub, list }) => (
                  <div key={sub.id}>
                    <div className="cell">
                      <span className="ico sm" style={{ background: tintBg(k.color) }}>{k.icon}</span>
                      <span className="cell-main"><div className="cell-title"><strong>{sub.name}</strong></div></span>
                      <span className={`cell-value${list.reduce((s, a) => s + a.balance, 0) < 0 ? " expense" : ""}`}>{won(list.reduce((s, a) => s + a.balance, 0))}</span>
                    </div>
                    {list.map((a) => row(a, true))}
                  </div>
                ))}
              </div>
            </section>
          );
        });
        if (orphans.length > 0) {
          cards.push(
            <section key="orphans" className="section">
              <div className="section-title"><span>분류 없음</span></div>
              <div className="list">{orphans.map((a) => row(a, false))}</div>
            </section>
          );
        }
        // 휴대폰: 한 줄로 순서대로 / 태블릿·데스크톱: 왼쪽·오른쪽 칸을 따로 위로 붙여 쌓기
        return (
          <div style={{ marginTop: 20 }}>
            <div className="stack-1">{cards}</div>
            <div className="stack-2">
              <div className="stack-col">{cards.filter((_, i) => i % 2 === 0)}</div>
              <div className="stack-col">{cards.filter((_, i) => i % 2 === 1)}</div>
            </div>
          </div>
        );
      })()}

      {archived.length > 0 && (
        <details className="section" style={{ marginTop: 12 }}>
          <summary className="section-title" style={{ cursor: "pointer" }}><span>숨긴 항목 {archived.length}개</span></summary>
          <div className="list">
            {archived.map((a) => (
              <div key={a.id} className="cell">
                <span className="cell-main">
                  <Link href={`/assets/${a.id}`} className="cell-title" style={{ color: "var(--label)" }}>{a.name}</Link>
                  <div className="cell-sub">{a.note || `${kindInfo(a.type).label} · ${won(a.balance)}`}</div>
                </span>
                <RestoreButton id={a.id} />
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
