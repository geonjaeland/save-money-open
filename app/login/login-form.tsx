"use client";

// 로그인: 구글 로그인이 켜져 있으면 자동으로 구글로 넘어갑니다.
//   브라우저에 구글 계정이 로그인돼 있고 한 번 허용했다면 클릭 없이 바로 들어옵니다.
//   ?manual=1 (로그아웃 직후) 이나 ?error=… 가 있으면 자동으로 넘기지 않습니다.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { signUpDirect } from "./actions";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

function friendlyError(message: string) {
  // 가입 제한(enforce_allowed_email)에 걸리면 Supabase 는 "Database error saving new user" 를 돌려줍니다
  if (/database error|signup_not_allowed/i.test(message))
    return "이 가계부에 등록된 이메일만 가입할 수 있어요. 가계부를 만든 사람에게 이메일 등록을 부탁해 주세요.";
  if (/already.*registered|already.*exists/i.test(message)) return "이미 가입한 이메일이에요. ‘이미 계정이 있어요’를 눌러 로그인해 주세요.";
  if (/signups? not allowed/i.test(message)) return "지금은 새로 가입할 수 없어요.";
  if (/not authorized|error sending|rate limit/i.test(message))
    return "확인 메일을 보내지 못했어요. Supabase 의 Authentication → Sign In / Providers → Email 에서 ‘Confirm email’ 을 끄고 다시 가입해 주세요.";
  return message;
}

// Supabase 에 구글 로그인이 켜져 있는지 확인 (공개 설정 API)
//   결과를 브라우저에 기억해 두고, 다음부터는 기다리지 않고 바로 구글로 넘어갑니다 (확인은 뒤에서 다시 해서 갱신).
const GOOGLE_CACHE_KEY = "googleLoginEnabled";

async function fetchGoogleEnabled() {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
    });
    const json = await res.json();
    const enabled = json?.external?.google === true;
    try { localStorage.setItem(GOOGLE_CACHE_KEY, enabled ? "1" : "0"); } catch {}
    return enabled;
  } catch {
    return false;
  }
}

async function googleEnabled() {
  let cached: string | null = null;
  try { cached = localStorage.getItem(GOOGLE_CACHE_KEY); } catch {}
  if (cached === "1") {
    void fetchGoogleEnabled(); // 뒤에서 갱신만
    return true;
  }
  return fetchGoogleEnabled();
}

export default function LoginForm({ firstRun }: { firstRun: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">(firstRun ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [google, setGoogle] = useState<"checking" | "on" | "off" | "redirecting">("checking");
  const [showEmail, setShowEmail] = useState(false);

  async function startGoogle() {
    setGoogle("redirecting");
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setMessage(friendlyError(error.message));
      setGoogle("on");
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get("error");
    if (error) setMessage(friendlyError(error));

    googleEnabled().then((enabled) => {
      if (!enabled) {
        setGoogle("off");
        setShowEmail(true);
      } else if (!error && !params.has("manual")) {
        startGoogle();
      } else {
        setGoogle("on");
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    const supabase = createClient();

    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage("이메일 또는 비밀번호를 확인해 주세요.");
      else {
        router.replace("/");
        router.refresh();
      }
    } else {
      const direct = await signUpDirect(email, password);
      const { data, error } =
        direct.status === "error" ? { data: { session: null }, error: { message: direct.message } }
        : direct.status === "created" ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
      if (error) setMessage(friendlyError(error.message));
      else if (!data.session) setMessage("확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.");
      else {
        router.replace("/onboarding");
        router.refresh();
      }
    }
    setLoading(false);
  }

  return (
    <main className="public-main">
      <div style={{ textAlign: "center", margin: "24px 0 32px" }}>
        <div style={{ fontSize: 56 }}>🐷</div>
        <h1 style={{ fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 32 }}>Save money</h1>
        <p className="muted" style={{ fontSize: 15 }}>{firstRun ? "설치가 끝났어요! 첫 계정을 만들어 주세요." : "혼자 또는 가족과 함께 쓰는 가계부"}</p>
      </div>

      {google !== "off" && (
        <div className="section">
          <button type="button" className="btn" onClick={startGoogle} disabled={google !== "on"}>
            {google === "checking" ? "확인 중…" : google === "redirecting" ? "구글 계정으로 로그인하는 중…" : "Google 계정으로 계속하기"}
          </button>
          {!showEmail && (
            <button type="button" className="btn secondary" onClick={() => setShowEmail(true)}>
              이메일로 로그인
            </button>
          )}
        </div>
      )}

      {message && <p className="error" style={{ textAlign: "center" }}>{message}</p>}

      {showEmail && (
        <form className="card" onSubmit={onSubmit}>
          <label className="label" htmlFor="email" style={{ marginTop: 0 }}>이메일</label>
          <input id="email" className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="label" htmlFor="password">비밀번호 (6자 이상)</label>
          <input id="password" className="input" type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="submit" className="btn" disabled={loading}>{mode === "login" ? "로그인" : "회원가입"}</button>
          <button type="button" className="btn secondary" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "처음이에요 (회원가입)" : "이미 계정이 있어요 (로그인)"}
          </button>
        </form>
      )}
      <p className="muted" style={{ textAlign: "center", marginTop: 24 }}>{firstRun ? "가계부를 만들고 나면 허용한 이메일만 가입할 수 있어요." : "허용된 이메일만 가입할 수 있어요."}</p>
    </main>
  );
}
