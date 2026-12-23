"use client";

// 로그인 후 가구가 없을 때: 새 가계부 만들기 또는 가족의 초대 코드로 참여하기
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function OnboardingPage() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [householdName, setHouseholdName] = useState("우리집");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  async function run(fn: "create_household" | "join_household") {
    setError("");
    if (!nickname.trim()) return setError("가계부에 표시할 이름을 입력해 주세요.");
    const supabase = createClient();
    const args =
      fn === "create_household"
        ? { p_name: householdName.trim() || "우리집", p_nickname: nickname.trim() }
        : { p_code: code, p_nickname: nickname.trim() };
    const { error } = await supabase.rpc(fn, args);
    if (error) {
      const noTables = error.code === "PGRST202"; // 함수가 없음 = 데이터베이스 준비 전
      return setError(noTables ? "데이터베이스가 아직 준비되지 않았어요. README 의 ‘직접 설치’에서 SQL 실행 단계를 확인해 주세요." : error.message);
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="public-main">
      <h1 style={{ fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 30, margin: "8px 4px 20px" }}>가계부 시작하기</h1>

      <div className="card section">
        <label className="label" htmlFor="nickname" style={{ marginTop: 0 }}>가계부에 표시할 내 이름</label>
        <input id="nickname" className="input" placeholder="예: 엄마, 아빠, 민수" value={nickname} onChange={(e) => setNickname(e.target.value)} />
      </div>

      <div className="card section">
        <strong>새 가계부 만들기</strong>
        <label className="label" htmlFor="hname">가계부 이름</label>
        <input id="hname" className="input" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} />
        <button className="btn" onClick={() => run("create_household")}>만들기</button>
      </div>

      <div className="card section">
        <strong>가족 가계부에 참여하기</strong>
        <label className="label" htmlFor="code">초대 코드 (12자리)</label>
        <input id="code" className="input" value={code} onChange={(e) => setCode(e.target.value.trim())} />
        <button className="btn secondary" onClick={() => run("join_household")}>참여하기</button>
      </div>

      {error && <p className="error">{error}</p>}
    </main>
  );
}
