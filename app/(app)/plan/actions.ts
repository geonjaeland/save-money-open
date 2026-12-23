"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { UUID } from "@/lib/data";

export type PlanState = { error?: string };
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const text = (fd: FormData, key: string, max: number) => String(fd.get(key) ?? "").trim().slice(0, max);

// 계획 항목 저장 (id 가 있으면 수정)
export async function savePlan(_prev: PlanState, fd: FormData): Promise<PlanState> {
  const { supabase, householdId, members } = await requireHousehold();
  const id = String(fd.get("id") ?? "");
  const memberId = String(fd.get("member_id") ?? "");
  const categoryId = String(fd.get("category_id") ?? "");
  const name = text(fd, "name", 30);
  const amount = Number(String(fd.get("amount") ?? "").replace(/[^0-9]/g, ""));
  const payDay = String(fd.get("pay_day") ?? "");
  const start = String(fd.get("start_month") ?? "");
  const end = fd.get("forever") === "on" ? "" : String(fd.get("end_month") ?? "");

  if (id && !UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!name) return { error: "항목 이름을 입력해 주세요." };
  if (memberId && !members.some((m) => m.user_id === memberId)) return { error: "누가 낼지 다시 선택해 주세요." };
  if (!Number.isSafeInteger(amount)) return { error: "금액을 확인해 주세요." };
  if (!MONTH.test(start)) return { error: "시작 월을 선택해 주세요." };
  if (end && !MONTH.test(end)) return { error: "끝나는 월을 확인해 주세요." };
  if (end && end < start) return { error: "끝나는 월이 시작 월보다 빨라요." };
  if (categoryId) {
    if (!UUID.test(categoryId)) return { error: "분류를 다시 선택해 주세요." };
    const { data: c } = await supabase.from("plan_categories").select("id").eq("household_id", householdId).eq("id", categoryId).maybeSingle();
    if (!c) return { error: "분류를 다시 선택해 주세요." };
  }
  const day = payDay ? Number(payDay) : null;
  if (day !== null && !(Number.isInteger(day) && day >= 1 && day <= 31)) return { error: "날짜를 확인해 주세요." };

  const row = {
    member_id: memberId || null,
    category_id: categoryId || null,
    name,
    amount,
    bank: text(fd, "bank", 30) || null,
    account_number: text(fd, "account_number", 40) || null,
    holder: text(fd, "holder", 30) || null,
    pay_day: day,
    memo: text(fd, "memo", 200) || null,
    start_month: `${start}-01`,
    end_month: end ? `${end}-01` : null,
  };
  const { data, error } = id
    ? await supabase.from("plans").update(row).eq("id", id).eq("household_id", householdId).select("id").single()
    : await supabase.from("plans").insert({ ...row, household_id: householdId }).select("id").single();
  if (error) return { error: error.message };
  revalidatePath("/plan");
  redirect(id ? `/plan/${data.id}` : "/plan");
}

export async function deletePlan(id: string): Promise<{ error?: string }> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { error } = await supabase.from("plans").delete().eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  revalidatePath("/plan");
  redirect("/plan");
}

// ---------------------------------------------------------------- 계획 분류 (대분류 → 세부항목)
type Result = { error?: string };
const COLOR = /^#[0-9a-f]{6}$/i;
const cleanIcon = (icon: string) => [...icon.trim()].slice(0, 2).join("");
const refreshPlan = () => revalidatePath("/plan", "layout");

async function addPlanCategory(name: string, icon: string, color: string, parentId: string | null): Promise<Result> {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) return { error: "이름을 입력해 주세요." };
  if (parentId && !UUID.test(parentId)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  let q = supabase.from("plan_categories").select("sort_order").eq("household_id", householdId);
  q = parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null);
  const { data: last } = await q.order("sort_order", { ascending: false }).limit(1);
  let parentColor = "#8E8E93";
  if (parentId) {
    const { data: p } = await supabase.from("plan_categories").select("color, parent_id").eq("household_id", householdId).eq("id", parentId).maybeSingle();
    if (!p || p.parent_id) return { error: "대분류를 다시 선택해 주세요." };
    parentColor = p.color;
  }
  const { error } = await supabase.from("plan_categories").insert({
    household_id: householdId,
    parent_id: parentId,
    name: trimmed,
    icon: parentId ? "" : cleanIcon(icon),
    color: parentId ? parentColor : COLOR.test(color) ? color : "#8E8E93",
    sort_order: (last?.[0]?.sort_order ?? 0) + 1,
  });
  if (error) return { error: error.message };
  refreshPlan();
  return {};
}

export async function addPlanMajor(name: string, icon: string, color: string): Promise<Result> {
  return addPlanCategory(name, icon, color, null);
}
export async function addPlanSub(parentId: string, name: string): Promise<Result> {
  return addPlanCategory(name, "", "", parentId);
}

export async function updatePlanCategory(id: string, name: string, icon: string, color: string): Promise<Result> {
  const trimmed = name.trim().slice(0, 20);
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!trimmed) return { error: "이름을 입력해 주세요." };
  const { supabase, householdId } = await requireHousehold();
  const { data: c } = await supabase.from("plan_categories").select("parent_id").eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!c) return { error: "이미 지워졌어요." };
  const patch: Record<string, string> = { name: trimmed };
  if (!c.parent_id) {
    if (!COLOR.test(color)) return { error: "색을 다시 골라 주세요." };
    patch.color = color;
    patch.icon = cleanIcon(icon);
  }
  const { error } = await supabase.from("plan_categories").update(patch).eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  if (!c.parent_id) await supabase.from("plan_categories").update({ color }).eq("household_id", householdId).eq("parent_id", id);
  refreshPlan();
  return {};
}

// 세부항목을 다른 대분류로 옮기기
export async function reparentPlanCategory(id: string, parentId: string): Promise<Result> {
  if (!UUID.test(id) || !UUID.test(parentId) || id === parentId) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const [{ data: c }, { data: p }] = await Promise.all([
    supabase.from("plan_categories").select("parent_id").eq("household_id", householdId).eq("id", id).maybeSingle(),
    supabase.from("plan_categories").select("parent_id, color").eq("household_id", householdId).eq("id", parentId).maybeSingle(),
  ]);
  if (!c || !c.parent_id) return { error: "세부항목만 옮길 수 있어요." };
  if (!p || p.parent_id) return { error: "대분류를 다시 선택해 주세요." };
  if (c.parent_id === parentId) return {};
  const { data: last } = await supabase.from("plan_categories").select("sort_order").eq("household_id", householdId).eq("parent_id", parentId).order("sort_order", { ascending: false }).limit(1);
  const { error } = await supabase.from("plan_categories").update({ parent_id: parentId, color: p.color, sort_order: (last?.[0]?.sort_order ?? 0) + 1 }).eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  refreshPlan();
  return {};
}

// 삭제: 세부항목 → 그 계획은 대분류로 옮김 / 대분류 → 세부항목도 지우고 계획은 미분류
export async function deletePlanCategory(id: string): Promise<Result> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { data: c } = await supabase.from("plan_categories").select("parent_id").eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!c) return { error: "이미 지워졌어요." };
  if (c.parent_id) {
    const { error } = await supabase.from("plans").update({ category_id: c.parent_id }).eq("household_id", householdId).eq("category_id", id);
    if (error) return { error: error.message };
  }
  const { error } = await supabase.from("plan_categories").delete().eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  refreshPlan();
  return {};
}

export async function movePlanCategory(id: string, dir: -1 | 1): Promise<Result> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { data: c } = await supabase.from("plan_categories").select("parent_id").eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!c) return {};
  let q = supabase.from("plan_categories").select("id").eq("household_id", householdId);
  q = c.parent_id ? q.eq("parent_id", c.parent_id) : q.is("parent_id", null);
  const { data: siblings } = await q.order("sort_order").order("created_at");
  const list = siblings ?? [];
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return {};
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((x, k) => supabase.from("plan_categories").update({ sort_order: k + 1 }).eq("id", x.id).eq("household_id", householdId)));
  refreshPlan();
  return {};
}
