import type { SupabaseClient } from "@supabase/supabase-js";

export type Kind = "cash" | "bank" | "card" | "savings" | "investment" | "loan";

export const KINDS: { kind: Kind; label: string; icon: string; color: string; debt: boolean }[] = [
  { kind: "bank", label: "은행", icon: "🏦", color: "#007AFF", debt: false },
  { kind: "card", label: "카드", icon: "💳", color: "#FF3B30", debt: true },
  { kind: "savings", label: "저축", icon: "🐷", color: "#34C759", debt: false },
  { kind: "investment", label: "투자", icon: "📈", color: "#AF52DE", debt: false },
  { kind: "loan", label: "대출", icon: "🏠", color: "#FF9500", debt: true },
  { kind: "cash", label: "현금", icon: "💵", color: "#30B0C7", debt: false },
];
export const kindInfo = (k: string) => KINDS.find((x) => x.kind === k) ?? KINDS[0];

export type AssetGroup = { id: string; name: string; kind: Kind; parent_id: string | null; sort_order: number };
export type AccountRow = {
  id: string;
  name: string;
  type: Kind;
  owner_id: string | null;
  initial_balance: number;
  balance: number;
  archived_at: string | null;
  group_id: string | null;
  created_at: string;
  note: string | null;
  maturity_date: string | null;
};

// 만기일이 있는 종류
export const HAS_MATURITY: Kind[] = ["savings", "investment"];

// 만기까지 남은 날 (오늘이 만기면 0, 지났으면 음수)
export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}
export function ddayLabel(date: string, today: string) {
  const d = daysUntil(date, today);
  return d > 0 ? `D-${d}` : d === 0 ? "오늘 만기" : `만기 ${-d}일 지남`;
}

export async function loadAssets(supabase: SupabaseClient, householdId: string) {
  const [{ data: groups }, { data: accounts }] = await Promise.all([
    supabase.from("asset_groups").select("id, name, kind, parent_id, sort_order").eq("household_id", householdId).order("sort_order"),
    supabase
      .from("account_balances")
      .select("id, name, type, owner_id, initial_balance, balance, archived_at, group_id, created_at, note, maturity_date")
      .eq("household_id", householdId)
      .order("created_at"),
  ]);
  const g = (groups ?? []) as AssetGroup[];
  const a = ((accounts ?? []) as AccountRow[]).map((x) => ({ ...x, balance: Number(x.balance), initial_balance: Number(x.initial_balance) }));
  const groupById = new Map(g.map((x) => [x.id, x]));
  const majorOfGroup = (id: string | null) => {
    const x = id ? groupById.get(id) : undefined;
    return x ? (x.parent_id ? groupById.get(x.parent_id) ?? x : x) : undefined;
  };
  return { groups: g, accounts: a, groupById, majorOfGroup };
}

// 자산/부채/순자산
export function assetTotals(accounts: AccountRow[]) {
  const active = accounts.filter((a) => !a.archived_at);
  const assets = active.filter((a) => a.balance > 0).reduce((s, a) => s + a.balance, 0);
  const debts = active.filter((a) => a.balance < 0).reduce((s, a) => s - a.balance, 0);
  return { assets, debts, net: assets - debts };
}
