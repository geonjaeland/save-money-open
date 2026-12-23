import type { SupabaseClient } from "@supabase/supabase-js";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Tx = {
  id: string;
  date: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  memo: string | null;
  created_by: string;
  recurring_id?: string | null;
};
export const TX_COLUMNS = "id, date, type, amount, account_id, to_account_id, category_id, memo, created_by, recurring_id";

// Supabase 는 한 번에 최대 1000행까지 주므로 나눠서 끝까지 가져오기
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000,
  maxRows = 50_000
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return out;
}

export type AccountLite = { id: string; name: string; type: string; archived_at: string | null };
export async function loadAccountsLite(supabase: SupabaseClient, householdId: string) {
  const { data } = await supabase
    .from("accounts")
    .select("id, name, type, archived_at")
    .eq("household_id", householdId)
    .order("created_at");
  return (data ?? []) as AccountLite[];
}

// PostgREST or() 필터 안에 넣어도 안전한 검색어
export function safeSearchTerm(q: string) {
  return q.replace(/[,()*%\\:"'.]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}
