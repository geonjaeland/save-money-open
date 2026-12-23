"use client";

// 대분류-소분류 편집기 (지출/수입 분류, 자산 분류 공용)
import { soft, tintBg } from "@/lib/colors";
import { useState, useTransition } from "react";

// extra: 줄 아래에 붙일 내용 (예: 자산 분류 안의 계좌 목록)
export type TreeNode = { id: string; name: string; icon?: string; color?: string; count?: number; note?: string; confirm: string; extra?: React.ReactNode };
export type TreeMajor = TreeNode & { subs: TreeNode[] };
type R = Promise<{ error?: string }>;

export type TreeActions = {
  addSub: (parentId: string, name: string) => R;
  update: (id: string, name: string, icon: string, color: string) => R;
  remove: (id: string) => R;
  move: (id: string, dir: -1 | 1) => R;
  reparent?: (id: string, parentId: string) => R; // 있으면 소분류를 다른 대분류로 옮길 수 있음
};
type Parent = { id: string; name: string };

export default function TreeEditor({
  majors,
  actions,
  styled,
}: {
  majors: TreeMajor[];
  actions: TreeActions;
  styled: boolean; // 아이콘·색 편집 여부
}) {
  return (
    <>
      {majors.map((m, i) => (
        <section key={m.id} className="section">
          <div className="list">
            <Row node={m} major actions={actions} styled={styled} first={i === 0} last={i === majors.length - 1} />
            {m.extra}
            {m.subs.map((s, j) => (
              <div key={s.id}>
                <Row node={s} actions={actions} styled={false} first={j === 0} last={j === m.subs.length - 1}
                  parentId={m.id} parents={majors.map((x) => ({ id: x.id, name: x.name }))} />
                {s.extra}
              </div>
            ))}
            <AddSub parentId={m.id} actions={actions} />
          </div>
        </section>
      ))}
    </>
  );
}

function Row({ node, major, actions, styled, first, last, parentId, parents }: {
  node: TreeNode; major?: boolean; actions: TreeActions; styled: boolean; first: boolean; last: boolean;
  parentId?: string; parents?: Parent[];
}) {
  const [editing, setEditing] = useState(false);
  const [parent, setParent] = useState(parentId ?? "");
  const canReparent = !major && !!actions.reparent && !!parents && parents.length > 1;
  const [name, setName] = useState(node.name);
  const [icon, setIcon] = useState(node.icon ?? "");
  const [color, setColor] = useState(node.color ?? "#8E8E93");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const run = (fn: () => R, after?: () => void) => start(async () => {
    const r = await fn();
    setError(r?.error ?? "");
    if (!r?.error) after?.();
  });

  if (!editing) {
    return (
      <div className={`cell${major ? "" : " indent"}`}>
        {major && <span className="ico" style={{ background: tintBg(node.color) }}>{node.icon || "📁"}</span>}
        <span className="cell-main">
          <div className="cell-title">{major ? <strong>{node.name}</strong> : node.name}</div>
          {(node.count !== undefined || node.note) && (
            <div className="cell-sub">{node.note ?? `${node.count}건`}</div>
          )}
        </span>
        <button type="button" className="text-btn" onClick={() => setEditing(true)}>편집</button>
      </div>
    );
  }

  return (
    <div className={`cell${major ? "" : " indent"}`} style={{ flexWrap: "wrap" }}>
      {styled && (
        <>
          <input className="emoji-input" value={icon} maxLength={4} onChange={(e) => setIcon(e.target.value)} aria-label="아이콘(이모지)" placeholder="🙂" />
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="색" />
        </>
      )}
      <input className="input" style={{ flex: 1, minWidth: 120, height: 38 }} value={name} maxLength={20} onChange={(e) => setName(e.target.value)} aria-label="이름" autoFocus />
      {canReparent && (
        <label className="row" style={{ width: "100%", gap: 8, fontSize: 14, color: "var(--label-2)" }}>
          대분류
          <select className="input" style={{ flex: 1, height: 38 }} value={parent} onChange={(e) => setParent(e.target.value)}>
            {parents!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
      <div className="row" style={{ width: "100%", justifyContent: "flex-end", gap: 2 }}>
        <button type="button" className="text-btn" disabled={pending || first} onClick={() => run(() => actions.move(node.id, -1))} aria-label="위로">▲</button>
        <button type="button" className="text-btn" disabled={pending || last} onClick={() => run(() => actions.move(node.id, 1))} aria-label="아래로">▼</button>
        <button type="button" className="text-btn danger" disabled={pending} onClick={() => {
          if (confirm(node.confirm)) run(() => actions.remove(node.id));
        }}>삭제</button>
        <button type="button" className="text-btn" disabled={pending} onClick={() => { setEditing(false); setName(node.name); setIcon(node.icon ?? ""); setColor(node.color ?? "#8E8E93"); setParent(parentId ?? ""); setError(""); }}>취소</button>
        <button type="button" className="text-btn" style={{ fontWeight: 800 }} disabled={pending || !name.trim()}
          onClick={() => run(async () => {
            const r = await actions.update(node.id, name, icon, color);
            if (r?.error || !canReparent || parent === parentId) return r;
            return actions.reparent!(node.id, parent);
          }, () => setEditing(false))}>
          {pending ? "…" : "저장"}
        </button>
      </div>
      {error && <p className="error" style={{ width: "100%" }}>{error}</p>}
    </div>
  );
}

function AddSub({ parentId, actions }: { parentId: string; actions: TreeActions }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="cell indent"
      style={{ flexWrap: "wrap" }}
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await actions.addSub(parentId, name);
          if (r?.error) setError(r.error);
          else { setError(""); setName(""); }
        });
      }}
    >
      <input className="plain-input" value={name} maxLength={20} placeholder="+ 소분류 추가" onChange={(e) => setName(e.target.value)} aria-label="새 소분류 이름" />
      {name.trim() && <button type="submit" className="text-btn" disabled={pending}>{pending ? "…" : "추가"}</button>}
      {error && <p className="error" style={{ width: "100%" }}>{error}</p>}
    </form>
  );
}

// 대분류 추가
export function AddMajorForm({
  add,
  styled,
  kinds,
  placeholder = "새 대분류 이름",
}: {
  add: (name: string, icon: string, color: string, kind: string) => R;
  styled: boolean;
  kinds?: { value: string; label: string }[];
  placeholder?: string;
}) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [color, setColor] = useState("#007AFF");
  const [kind, setKind] = useState(kinds?.[0]?.value ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="section"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await add(name, icon, color, kind);
          if (r?.error) setError(r.error);
          else { setError(""); setName(""); setIcon(""); }
        });
      }}
    >
      <div className="section-title"><span>대분류 추가</span></div>
      <div className="list">
        <div className="cell" style={{ flexWrap: "wrap" }}>
          {styled && (
            <>
              <input className="emoji-input" value={icon} maxLength={4} onChange={(e) => setIcon(e.target.value)} aria-label="아이콘(이모지)" placeholder="🙂" />
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="색" />
            </>
          )}
          {kinds && (
            <select className="input" style={{ width: "auto", height: 38 }} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="종류">
              {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          )}
          <input className="input" style={{ flex: 1, minWidth: 120, height: 38 }} value={name} maxLength={20} placeholder={placeholder} onChange={(e) => setName(e.target.value)} aria-label="새 대분류 이름" />
          <button type="submit" className="btn sm" disabled={pending || !name.trim()}>{pending ? "…" : "추가"}</button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
