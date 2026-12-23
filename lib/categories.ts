import type { SupabaseClient } from "@supabase/supabase-js";

export type Category = {
  id: string;
  name: string;
  type: "income" | "expense";
  color: string;
  icon: string;
  parent_id: string | null;
  sort_order: number;
};

export type CategoryTree = {
  all: Category[];
  byId: Map<string, Category>;
  majors: (type: "income" | "expense") => Category[];
  subsOf: (majorId: string) => Category[];
  majorOf: (id: string | null | undefined) => Category | null;
  label: (id: string | null | undefined) => string; // "식비 › 외식"
};

export async function loadCategories(supabase: SupabaseClient, householdId: string): Promise<CategoryTree> {
  const { data } = await supabase
    .from("categories")
    .select("id, name, type, color, icon, parent_id, sort_order")
    .eq("household_id", householdId)
    .order("sort_order");
  return buildTree((data ?? []) as Category[]);
}

export function buildTree(all: Category[]): CategoryTree {
  const byId = new Map(all.map((c) => [c.id, c]));
  const majorOf = (id: string | null | undefined) => {
    const c = id ? byId.get(id) : undefined;
    if (!c) return null;
    return c.parent_id ? byId.get(c.parent_id) ?? c : c;
  };
  return {
    all,
    byId,
    majors: (type) => all.filter((c) => c.type === type && !c.parent_id),
    subsOf: (majorId) => all.filter((c) => c.parent_id === majorId),
    majorOf,
    label: (id) => {
      const c = id ? byId.get(id) : undefined;
      if (!c) return "미분류";
      const p = c.parent_id ? byId.get(c.parent_id) : undefined;
      return p ? `${p.name} › ${c.name}` : c.name;
    },
  };
}
