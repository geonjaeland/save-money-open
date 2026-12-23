"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { addAllowedEmail, removeAllowedEmail, updateHouseholdName, updateNickname } from "./actions";

// 이름 한 줄 수정 (가계부 이름, 내 이름)
export function NameForm({ id, label, initial, kind }: { id: string; label: string; initial: string; kind: "household" | "nickname" }) {
  const [value, setValue] = useState(initial);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, startTransition] = useTransition();
  const changed = value.trim() && value.trim() !== initial;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = kind === "household" ? await updateHouseholdName(value) : await updateNickname(value);
          setMsg(res.error ? { error: res.error } : { ok: "저장했어요." });
        });
      }}
    >
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input id={id} value={value} maxLength={kind === "household" ? 30 : 20} onChange={(e) => { setValue(e.target.value); setMsg({}); }} />
        {changed && <button type="submit" className="text-btn" style={{ fontWeight: 800 }} disabled={pending}>{pending ? "…" : "저장"}</button>}
        {msg.ok && !changed && <span className="success" style={{ margin: 0 }}>✓</span>}
      </div>
      {msg.error && <p className="error" style={{ padding: "0 16px 10px" }}>{msg.error}</p>}
    </form>
  );
}

export function CopyInviteCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="cell">
      <span className="cell-main"><span className="num" style={{ fontSize: 24, letterSpacing: 3 }}>{code}</span></span>
      <button
        type="button"
        className="btn sm secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            prompt("아래 코드를 복사해 주세요.", code);
          }
        }}
      >
        {copied ? "복사됨" : "복사"}
      </button>
    </div>
  );
}

// 가입을 허용할 이메일 목록 (만든 사람에게만 보임)
export function AllowedEmails({ emails, me }: { emails: string[]; me: string }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ error?: string }>, done?: () => void) =>
    startTransition(async () => {
      const res = await fn();
      setError(res.error ?? "");
      if (!res.error) done?.();
    });

  return (
    <div className="list">
      {emails.map((email) => (
        <div key={email} className="cell">
          <span className="cell-main"><div className="cell-title">{email}{email === me.toLowerCase() && <span className="muted"> (나)</span>}</div></span>
          {email !== me.toLowerCase() && (
            <button
              type="button"
              className="btn sm secondary"
              disabled={pending}
              onClick={() => {
                if (confirm(`${email} 을(를) 뺄까요?\n이미 참여한 사람이면 더 이상 가계부를 볼 수 없어요. 적어 둔 내역은 남아요.`)) run(() => removeAllowedEmail(email));
              }}
            >
              빼기
            </button>
          )}
        </div>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); run(() => addAllowedEmail(value), () => setValue("")); }}>
        <div className="field">
          <input aria-label="허용할 이메일" type="email" required placeholder="family@example.com" value={value} onChange={(e) => { setValue(e.target.value); setError(""); }} style={{ textAlign: "left" }} />
          <button type="submit" className="text-btn" style={{ fontWeight: 800 }} disabled={pending || !value.trim()}>{pending ? "…" : "추가"}</button>
        </div>
      </form>
      {error && <p className="error" style={{ padding: "0 16px 10px" }}>{error}</p>}
    </div>
  );
}

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className="cell danger"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await createClient().auth.signOut();
        router.replace("/login?manual=1"); // 로그아웃 직후엔 구글 자동 로그인 안 함
        router.refresh();
      }}
    >
      {pending ? "로그아웃 중…" : "로그아웃"}
    </button>
  );
}
