"use client";

// 가족 중 누가 내역을 입력/수정/삭제하면 이 화면을 자동으로 새로고침합니다.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function RealtimeRefresh({ householdId }: { householdId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };

    const channel = supabase
      .channel(`transactions-${householdId}`)
      // 추가/수정은 우리 가구 것만 받음
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "transactions", filter: `household_id=eq.${householdId}` }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "transactions", filter: `household_id=eq.${householdId}` }, refresh)
      // 삭제 이벤트는 Supabase 가 필터를 지원하지 않아 따로 받음 (id 만 전달됨)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "transactions" }, refresh)
      .subscribe();

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [householdId, router]);

  return null;
}
