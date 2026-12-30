import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll, type Tx } from "./data";

// 한 계좌에서 본 돈의 흐름: 내역마다 "그 내역까지 반영한 잔액"
export type Flow = { accountId: string; after: Map<string, number> };
type Row = Pick<Tx, "id" | "type" | "amount" | "account_id">;

// 이 계좌에서 늘어난(+) / 줄어든(-) 금액 (account_balances 뷰와 같은 규칙)
export const delta = (t: Omit<Row, "id">, accountId: string) =>
  t.account_id === accountId ? (t.type === "income" ? t.amount : -t.amount) : t.amount;

// 현재 잔액에서 최신 내역부터 거꾸로 되짚음. rows 는 가장 최근 내역부터 빠짐없이 이어져 있어야 함
export function runningFlow(rows: Row[], accountId: string, balance: number): Flow {
  const after = new Map<string, number>();
  for (const t of rows) {
    after.set(t.id, balance);
    balance -= delta(t, accountId);
  }
  return { accountId, after };
}

// since 이후의 내역별 잔액 (종류·분류로 거른 목록에서도 맞도록 이 계좌의 모든 내역으로 계산)
export async function loadFlow(supabase: SupabaseClient, householdId: string, accountId: string, since: string) {
  const [{ data: a }, rows] = await Promise.all([
    supabase.from("account_balances").select("balance").eq("household_id", householdId).eq("id", accountId).maybeSingle(),
    fetchAll<Row>((from, to) =>
      supabase.from("transactions").select("id, type, amount, account_id")
        .eq("household_id", householdId).gte("date", since)
        .or(`account_id.eq.${accountId},to_account_id.eq.${accountId}`)
        .order("date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to)),
  ]);
  return a ? runningFlow(rows, accountId, Number(a.balance)) : undefined;
}
