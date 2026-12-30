"use client";

import { useActionState, useState } from "react";
import { saveAccount, type ActionState } from "./actions";
import { KINDS, HAS_MATURITY, type AssetGroup, type Kind } from "@/lib/assets";
import { commaSigned } from "@/lib/format";
import { useFormGuard, filled } from "@/components/form-guard";
import type { Member } from "@/lib/household";

export type AccountInitial = { id: string; name: string; group_id: string | null; type: Kind; owner_id: string | null; initial_balance: number; note: string | null; maturity_date: string | null };

export default function AccountForm({
  groups,
  members,
  initial,
  defaultGroup,
}: {
  groups: AssetGroup[];
  members: Member[];
  initial?: AccountInitial;
  defaultGroup?: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveAccount, {});
  const startGroup = initial?.group_id ?? defaultGroup ?? groups.find((g) => g.parent_id && g.kind === "bank")?.id ?? groups[0]?.id ?? "";
  const startKind = (groups.find((g) => g.id === startGroup)?.kind ?? initial?.type ?? "bank") as Kind;
  const [kind, setKind] = useState<Kind>(startKind);
  const [groupId, setGroupId] = useState(startGroup);
  const [balance, setBalance] = useState(initial ? commaSigned(String(initial.initial_balance)) : "");

  const kindGroups = groups.filter((g) => g.kind === kind);
  const kindMajors = kindGroups.filter((g) => !g.parent_id);
  const debt = KINDS.find((k) => k.kind === kind)?.debt;

  const guard = useFormGuard(action, (fd) => [
    { id: "group", label: "분류", ok: filled(fd, "group_id") },
    { id: "name", label: "이름", ok: filled(fd, "name") },
  ]);

  return (
    <form {...guard.formProps}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="group_id" value={groupId} />

      <div className="section">
        <div className="section-title"><span>종류</span></div>
        <div className="chips">
          {KINDS.filter((k) => groups.some((g) => g.kind === k.kind)).map((k) => (
            <button
              key={k.kind}
              type="button"
              className={`chip${kind === k.kind ? " active" : ""}`}
              onClick={() => {
                setKind(k.kind);
                const first = groups.find((g) => g.kind === k.kind && g.parent_id) ?? groups.find((g) => g.kind === k.kind);
                setGroupId(first?.id ?? "");
              }}
            >
              {k.icon} {k.label}
            </button>
          ))}
        </div>
      </div>

      <div className="form-list section">
        <div className="field">
          <label htmlFor="group">분류</label>
          <select id="group" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            {kindMajors.map((m) => {
              const subs = kindGroups.filter((g) => g.parent_id === m.id);
              return (
                <optgroup key={m.id} label={m.name}>
                  <option value={m.id}>{m.name} (소분류 없음)</option>
                  {subs.map((s) => <option key={s.id} value={s.id}>{m.name} › {s.name}</option>)}
                </optgroup>
              );
            })}
          </select>
        </div>
        <div className="field">
          <label htmlFor="name">이름</label>
          <input id="name" name="name" required maxLength={30} placeholder={kind === "card" ? "예: 현대카드" : "예: 국민 생활비 통장"} defaultValue={initial?.name ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="owner">사용자</label>
          <select id="owner" name="owner_id" defaultValue={initial?.owner_id ?? ""}>
            <option value="">공용</option>
            {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.nickname}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="initial">시작 잔액</label>
          <input id="initial" name="initial_balance" inputMode="text" placeholder="0" value={balance} onChange={(e) => setBalance(commaSigned(e.target.value))} />
          <span className="muted">원</span>
        </div>
        {HAS_MATURITY.includes(kind) && (
          <div className="field">
            <label htmlFor="maturity">만기일</label>
            <input id="maturity" name="maturity_date" type="date" defaultValue={initial?.maturity_date ?? ""} />
          </div>
        )}
        <div className="field">
          <label htmlFor="note">메모</label>
          <input id="note" name="note" maxLength={200} placeholder="예: 2026-12 해지, 만기 2027-03" defaultValue={initial?.note ?? ""} />
        </div>
      </div>
      <p className="section-foot">
        {debt
          ? "카드값·대출처럼 갚아야 할 돈은 앞에 - 를 붙여 적어 주세요. (예: -1,200,000)"
          : "기록을 시작하기 전에 들어 있던 금액이에요. 잔액 = 시작 잔액 + 수입 − 지출 ± 이체"}
      </p>

      {guard.notice}
      {state.error && <p className="error">{state.error}</p>}
      <button type="submit" className="btn" disabled={pending}>{pending ? "저장 중…" : initial ? "수정 저장" : "추가"}</button>
    </form>
  );
}
