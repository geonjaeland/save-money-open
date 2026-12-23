// 계획: 가족 구성원별로 매달 내야 하는 돈
import type { SupabaseClient } from "@supabase/supabase-js";

export type Plan = {
  id: string;
  member_id: string | null; // null = 공동
  category_id: string | null; // 계획 분류 (대분류 또는 세부항목)
  name: string;
  amount: number;
  bank: string | null;
  account_number: string | null;
  holder: string | null;
  pay_day: number | null;
  memo: string | null;
  start_month: string; // YYYY-MM-01
  end_month: string | null;
  sort_order: number;
};

export const PLAN_COLUMNS = "id, member_id, category_id, name, amount, bank, account_number, holder, pay_day, memo, start_month, end_month, sort_order";

export async function loadPlans(supabase: SupabaseClient, householdId: string) {
  const { data } = await supabase.from("plans").select(PLAN_COLUMNS).eq("household_id", householdId)
    .order("sort_order").order("created_at");
  return (data ?? []) as Plan[];
}

// 이번 달(YYYY-MM) 기준 상태
export function planStatus(p: Plan, month: string): "active" | "upcoming" | "ended" {
  const m = `${month}-01`;
  if (p.start_month > m) return "upcoming";
  if (p.end_month && p.end_month < m) return "ended";
  return "active";
}

// 끝나는 달까지 남은 개월 수 (이번 달 포함)
export function monthsLeft(p: Plan, month: string) {
  if (!p.end_month) return null;
  const [y1, m1] = month.split("-").map(Number);
  const [y2, m2] = p.end_month.slice(0, 7).split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
}

export function periodLabel(p: Plan, month: string) {
  const start = p.start_month.slice(0, 7);
  if (!p.end_month) return `${start}부터 계속`;
  const left = monthsLeft(p, month);
  const end = p.end_month.slice(0, 7);
  return left !== null && left > 0 && p.start_month <= `${month}-01` ? `${end}까지 · ${left}개월 남음` : `${start} ~ ${end}`;
}

// ---------------------------------------------------------------- 계획 분류 (대분류 → 세부항목)
export type PlanCategory = { id: string; parent_id: string | null; name: string; icon: string; color: string; sort_order: number };

const DEFAULTS = [
  { name: "보험", icon: "🛡️", color: "#5B8DEF" },
  { name: "생활비", icon: "🛒", color: "#F2A65A" },
  { name: "저축", icon: "🐷", color: "#7BC8A4" },
  { name: "용돈", icon: "💸", color: "#C39BD3" },
  { name: "기타", icon: "📦", color: "#A0A7B8" },
];

export async function loadPlanCategories(supabase: SupabaseClient, householdId: string) {
  const q = () => supabase.from("plan_categories").select("id, parent_id, name, icon, color, sort_order")
    .eq("household_id", householdId).order("sort_order").order("created_at");
  let { data } = await q();
  // 처음 쓰는 가계부: 기본 대분류 만들기
  if (data && data.length === 0) {
    await supabase.from("plan_categories").insert(DEFAULTS.map((d, i) => ({ ...d, household_id: householdId, sort_order: i + 1 })));
    ({ data } = await q());
  }
  const all = (data ?? []) as PlanCategory[];
  const byId = new Map(all.map((c) => [c.id, c]));
  const majors = all.filter((c) => !c.parent_id);
  const subsOf = (id: string) => all.filter((c) => c.parent_id === id);
  const majorOf = (id: string | null) => {
    const c = id ? byId.get(id) : undefined;
    return c ? (c.parent_id ? byId.get(c.parent_id) : c) : undefined;
  };
  const label = (id: string | null) => {
    const c = id ? byId.get(id) : undefined;
    if (!c) return "미분류";
    const m = majorOf(id);
    return m && m.id !== c.id ? `${m.name} › ${c.name}` : c.name;
  };
  return { all, byId, majors, subsOf, majorOf, label };
}
export type PlanTree = Awaited<ReturnType<typeof loadPlanCategories>>;

// 입력 화면의 분류 선택지
export const categoryOptions = (tree: PlanTree) =>
  tree.majors.map((m) => ({ id: m.id, name: m.name, icon: m.icon, subs: tree.subsOf(m.id).map((s) => ({ id: s.id, name: s.name })) }));
