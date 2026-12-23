import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Member = { user_id: string; nickname: string; role: string };

type MembershipRow = {
  household_id: string;
  nickname: string;
  households: { name: string; invite_code: string; household_members: Member[] } | null;
};

// 현재 로그인한 사용자의 가구 정보. 가구가 없으면 온보딩으로 보냅니다.
//   - cache(): 한 번의 화면 요청 안에서는 layout·page 가 불러도 한 번만 실행
//   - getClaims(): JWT 서명만 검사 (네트워크 왕복 없음)
//   - 날짜가 된 월 반복 내역을 이때 만들어 둡니다 (apply_recurring)
export const requireHousehold = cache(async () => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) redirect("/login");

  const user = { id: claims.sub, email: (claims.email as string | undefined) ?? "" };

  const { data, error } = await supabase
    .from("household_members")
    .select("household_id, nickname, households(name, invite_code, household_members(user_id, nickname, role))")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  let membership = data as unknown as MembershipRow | null;

  // 합친 쿼리가 실패하면 나눠서 다시 시도 — 온보딩으로 잘못 보내지 않도록
  if (error) {
    console.error("[requireHousehold] 합친 쿼리 실패, 나눠서 다시 시도:", error.message);
    const { data: m } = await supabase
      .from("household_members")
      .select("household_id, nickname, households(name, invite_code)")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    if (m) {
      const { data: members } = await supabase
        .from("household_members")
        .select("user_id, nickname, role")
        .eq("household_id", m.household_id);
      const h = m.households as unknown as { name: string; invite_code: string };
      membership = { household_id: m.household_id, nickname: m.nickname, households: { ...h, household_members: (members ?? []) as Member[] } };
    }
  }

  if (!membership?.households) redirect("/onboarding");

  const { error: recurringError } = await supabase.rpc("apply_recurring", { hid: membership.household_id });
  if (recurringError) console.error("[apply_recurring]", recurringError.message);

  return {
    supabase,
    user,
    householdId: membership.household_id,
    householdName: membership.households.name,
    inviteCode: membership.households.invite_code,
    myNickname: membership.nickname,
    members: membership.households.household_members ?? [],
  };
});
