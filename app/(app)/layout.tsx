// 로그인한 가족만 보는 화면들의 공통 틀 (메뉴 + 실시간 새로고침)
import { requireHousehold } from "@/lib/household";
import AppNav from "@/components/nav";
import RealtimeRefresh from "@/components/realtime";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { householdId, householdName } = await requireHousehold();
  return (
    <div className="shell">
      <AppNav householdName={householdName} />
      <main className="main">{children}</main>
      <RealtimeRefresh householdId={householdId} />
    </div>
  );
}
