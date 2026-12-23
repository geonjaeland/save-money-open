import type { SupabaseClient } from "@supabase/supabase-js";

export type BudgetInfo = {
  month: string | null;           // 실제로 적용된 예산의 달 (YYYY-MM-01). 없으면 null
  total: number | null;           // 전체 예산
  byCategory: Map<string, number>; // 카테고리별 예산
};

// 그 달의 예산을 불러옵니다. 그 달에 정해 둔 예산이 없으면 가장 최근 달의 예산을 이어서 씁니다.
export async function loadBudgets(
  supabase: SupabaseClient,
  householdId: string,
  monthStart: string
): Promise<BudgetInfo> {
  // 쿼리 한 번: 이 달 이전 예산을 최신 달부터 가져와서, 가장 최근 달 것만 씁니다.
  const { data } = await supabase
    .from("budgets")
    .select("month, category_id, amount")
    .eq("household_id", householdId)
    .lte("month", monthStart)
    .order("month", { ascending: false })
    .limit(300);

  const latestMonth = (data?.[0]?.month as string | undefined) ?? null;
  const info: BudgetInfo = { month: latestMonth, total: null, byCategory: new Map() };
  for (const b of data ?? []) {
    if (b.month !== latestMonth) break;
    if (b.category_id) info.byCategory.set(b.category_id as string, Number(b.amount));
    else info.total = Number(b.amount);
  }
  return info;
}
