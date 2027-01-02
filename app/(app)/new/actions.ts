"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireHousehold } from "@/lib/household";

export type FormState = { error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refresh() {
  revalidatePath("/", "layout");
}

// 내역 저장: 폼에 id 가 있으면 수정, 없으면 새로 추가
export async function saveTransaction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, householdId } = await requireHousehold();

  const id = String(formData.get("id") ?? "");
  const type = String(formData.get("type"));
  const amount = Number(String(formData.get("amount") ?? "").replace(/[^0-9]/g, ""));
  const date = String(formData.get("date") ?? "");
  const accountId = String(formData.get("account_id") ?? "");
  const toAccountId = String(formData.get("to_account_id") ?? "");
  const categoryId = String(formData.get("category_id") ?? "");
  const memo = String(formData.get("memo") ?? "").trim().slice(0, 200);

  if (id && !UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!["income", "expense", "transfer"].includes(type)) return { error: "종류를 선택해 주세요." };
  if (!amount || amount <= 0 || !Number.isSafeInteger(amount)) return { error: "금액을 입력해 주세요." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "날짜를 확인해 주세요." };
  if (!UUID.test(accountId)) return { error: "결제수단을 선택해 주세요." };
  if (type === "transfer" && (!UUID.test(toAccountId) || toAccountId === accountId))
    return { error: "받는 계좌를 다른 계좌로 선택해 주세요." };
  if (type !== "transfer" && categoryId && !UUID.test(categoryId)) return { error: "카테고리를 다시 선택해 주세요." };

  // 고른 결제수단/카테고리가 우리 가구 것인지 확인
  const accountIds = type === "transfer" ? [accountId, toAccountId] : [accountId];
  const { data: found } = await supabase.from("accounts").select("id").eq("household_id", householdId).in("id", accountIds);
  if ((found ?? []).length !== accountIds.length) return { error: "결제수단을 다시 선택해 주세요." };
  if (type !== "transfer" && categoryId) {
    const { data: cat } = await supabase
      .from("categories").select("id").eq("household_id", householdId).eq("id", categoryId).maybeSingle();
    if (!cat) return { error: "카테고리를 다시 선택해 주세요." };
  }

  const row = {
    type,
    amount,
    date,
    account_id: accountId,
    to_account_id: type === "transfer" ? toAccountId : null,
    category_id: type === "transfer" ? null : categoryId || null,
    memo: memo || null,
  };

  const { error } = id
    ? await supabase.from("transactions").update(row).eq("id", id).eq("household_id", householdId)
    : await supabase.from("transactions").insert({ ...row, household_id: householdId });

  if (error) return { error: error.message };
  refresh();
  redirect(`/history?month=${date.slice(0, 7)}`);
}

// 내역 삭제 (stay: 목록에서 지울 때는 보던 화면에 그대로)
export async function deleteTransaction(id: string, month: string, stay = false): Promise<{ error?: string }> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { error } = await supabase.from("transactions").delete().eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  refresh();
  if (stay) return {};
  redirect(/^\d{4}-\d{2}$/.test(month) ? `/history?month=${month}` : "/history");
}
