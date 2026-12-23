// Supabase 가 아직 연결되지 않았을 때만 보이는 안내 화면
import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/supabase/env";

export default function SetupPage() {
  if (isConfigured) redirect("/");
  return (
    <main className="public-main">
      <div style={{ textAlign: "center", margin: "24px 0 32px" }}>
        <div style={{ fontSize: 56 }}>🐷</div>
        <h1 style={{ fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 30 }}>거의 다 됐어요</h1>
        <p className="muted" style={{ fontSize: 15 }}>데이터를 저장할 Supabase 를 연결해 주세요.</p>
      </div>
      <div className="card section">
        <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.9 }}>
          <li>Vercel 에서 이 프로젝트를 열고 <strong>Storage</strong> 로 갑니다.</li>
          <li><strong>Supabase</strong> 를 만들어 이 프로젝트에 연결합니다.</li>
          <li><strong>Deployments</strong> 에서 맨 위 배포를 <strong>Redeploy</strong> 합니다.</li>
        </ol>
      </div>
    </main>
  );
}
