"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { loadCategories } from "@/lib/categories";
import { fetchAll, UUID } from "@/lib/data";
import { todayKST } from "@/lib/format";
import { guessCategory, parseCardText } from "@/lib/card-paste";

export type ImportRow = { date: string; memo: string; amount: number; categoryId: string; cancelled: boolean };
export type Existing = { date: string; amount: number; memo: string | null; account_id: string };
export type ReadResult = { error?: string; rows?: ImportRow[]; existing?: Existing[]; checkAmounts?: boolean };

const MAX = 100;
const sameName = (s: string) => s.toLowerCase().replace(/\s+/g, "");
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

// 붙여넣은 글자 읽기: 저장하지 않고 확인할 목록만 만듦
export async function readCardText(text: string): Promise<ReadResult> {
  const { supabase, householdId } = await requireHousehold();
  const { rows, checkAmounts } = parseCardText(String(text).slice(0, 50_000), todayKST());
  if (!rows.length) return { error: "날짜가 있는 내역을 찾지 못했어요. 가게 이름, 날짜, 금액이 모두 들어가게 복사해 주세요." };
  if (rows.length > MAX) return { error: `한 번에 ${MAX}건까지 넣을 수 있어요. 나눠서 붙여넣어 주세요.` };

  const dates = rows.map((r) => r.date).sort();
  try {
    const [tree, past, existing] = await Promise.all([
      loadCategories(supabase, householdId),
      fetchAll<{ memo: string; category_id: string }>((a, b) => supabase.from("transactions").select("memo, category_id")
        .eq("household_id", householdId).eq("type", "expense").not("memo", "is", null).not("category_id", "is", null)
        .order("date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b) as never, 1000, 3000),
      fetchAll<Existing>((a, b) => supabase.from("transactions").select("date, amount, memo, account_id")
        .eq("household_id", householdId).eq("type", "expense").gte("date", shift(dates[0], -3)).lte("date", shift(dates[dates.length - 1], 3))
        .order("date").order("id").range(a, b) as never),
    ]);
    const used = new Map<string, string>();
    for (const p of past) if (!used.has(sameName(p.memo))) used.set(sameName(p.memo), p.category_id);
    return { checkAmounts, existing, rows: rows.map((r) => ({ ...r, categoryId: used.get(sameName(r.memo)) ?? guessCategory(r.memo, tree.all) })) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

// 확인한 내역을 한꺼번에 저장 (하나라도 문제가 있으면 아무것도 저장하지 않음)
export async function saveImport(accountId: string, rows: Omit<ImportRow, "cancelled">[]): Promise<{ error?: string }> {
  const { supabase, householdId } = await requireHousehold();
  if (!UUID.test(accountId)) return { error: "결제수단을 선택해 주세요." };
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX) return { error: "저장할 내역을 골라 주세요." };
  for (const r of rows) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return { error: "날짜를 확인해 주세요." };
    if (!Number.isSafeInteger(r.amount) || r.amount <= 0) return { error: "금액을 확인해 주세요." };
    if (r.categoryId && !UUID.test(r.categoryId)) return { error: "분류를 다시 골라 주세요." };
  }
  const { data: acc } = await supabase.from("accounts").select("id").eq("household_id", householdId).eq("id", accountId).is("archived_at", null).maybeSingle();
  if (!acc) return { error: "결제수단을 다시 선택해 주세요." };
  const catIds = [...new Set(rows.map((r) => r.categoryId).filter(Boolean))];
  if (catIds.length) {
    const { data: cats } = await supabase.from("categories").select("id").eq("household_id", householdId).eq("type", "expense").in("id", catIds);
    if ((cats ?? []).length !== catIds.length) return { error: "분류를 다시 골라 주세요." };
  }
  const { error } = await supabase.from("transactions").insert(rows.map((r) => ({
    household_id: householdId, type: "expense", date: r.date, amount: r.amount, account_id: accountId,
    category_id: r.categoryId || null, memo: String(r.memo ?? "").trim().slice(0, 200) || null,
  })));
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  redirect(`/history?month=${rows.map((r) => r.date).sort().at(-1)!.slice(0, 7)}`);
}
