"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { UUID } from "@/lib/data";

export type RecurringState = { error?: string };
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

// 반복 내역 저장 (id 가 있으면 수정). 저장 후 날짜가 된 달은 바로 기록됨
export async function saveRecurring(_prev: RecurringState, fd: FormData): Promise<RecurringState> {
  const { supabase, householdId } = await requireHousehold();
  const id = String(fd.get("id") ?? "");
  const type = String(fd.get("type") ?? "");
  const amount = Number(String(fd.get("amount") ?? "").replace(/[^0-9]/g, ""));
  const accountId = String(fd.get("account_id") ?? "");
  const toAccountId = String(fd.get("to_account_id") ?? "");
  const categoryId = String(fd.get("category_id") ?? "");
  const memo = String(fd.get("memo") ?? "").trim().slice(0, 200);
  const day = Number(fd.get("day_of_month"));
  const startMonth = String(fd.get("start_month") ?? "");
  const endMonth = String(fd.get("end_month") ?? "");
  const active = fd.get("active") !== "off";

  if (id && !UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!["income", "expense", "transfer"].includes(type)) return { error: "종류를 선택해 주세요." };
  if (!amount || !Number.isSafeInteger(amount)) return { error: "금액을 입력해 주세요." };
  if (!UUID.test(accountId)) return { error: "계좌를 선택해 주세요." };
  if (type === "transfer" && (!UUID.test(toAccountId) || toAccountId === accountId)) return { error: "받는 계좌를 다른 계좌로 선택해 주세요." };
  if (type !== "transfer" && categoryId && !UUID.test(categoryId)) return { error: "분류를 다시 선택해 주세요." };
  if (!Number.isInteger(day) || day < 1 || day > 31) return { error: "날짜(매월 며칠)를 골라 주세요." };
  if (!MONTH.test(startMonth)) return { error: "시작 달을 골라 주세요." };
  if (endMonth && (!MONTH.test(endMonth) || endMonth < startMonth)) return { error: "끝나는 달은 시작 달보다 뒤여야 해요." };

  const accountIds = type === "transfer" ? [accountId, toAccountId] : [accountId];
  const { data: found } = await supabase.from("accounts").select("id").eq("household_id", householdId).in("id", accountIds);
  if ((found ?? []).length !== accountIds.length) return { error: "계좌를 다시 선택해 주세요." };
  if (type !== "transfer" && categoryId) {
    const { data: cat } = await supabase.from("categories").select("id, type").eq("household_id", householdId).eq("id", categoryId).maybeSingle();
    if (!cat || cat.type !== type) return { error: "분류를 다시 선택해 주세요." };
  }

  const row = {
    type,
    amount,
    account_id: accountId,
    to_account_id: type === "transfer" ? toAccountId : null,
    category_id: type === "transfer" ? null : categoryId || null,
    memo: memo || null,
    day_of_month: day,
    start_month: `${startMonth}-01`,
    end_month: endMonth ? `${endMonth}-01` : null,
    active,
  };

  if (id) {
    // 이미 기록된 달은 다시 만들지 않음 (last_month 유지) — 고친 내용은 다음 달부터 적용
    const { error } = await supabase.from("recurring_rules").update(row).eq("id", id).eq("household_id", householdId);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase.from("recurring_rules").insert({ ...row, household_id: householdId });
    if (error) return { error: error.message };
  }
  await supabase.rpc("apply_recurring", { hid: householdId });
  revalidatePath("/", "layout");
  redirect("/recurring");
}

export async function deleteRecurring(id: string): Promise<{ error?: string }> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { error } = await supabase.from("recurring_rules").delete().eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  redirect("/recurring");
}

export async function toggleRecurring(id: string, active: boolean): Promise<{ error?: string }> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { error } = await supabase.from("recurring_rules").update({ active }).eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  if (active) await supabase.rpc("apply_recurring", { hid: householdId });
  revalidatePath("/", "layout");
  return {};
}
