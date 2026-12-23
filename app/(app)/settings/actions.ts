"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLOR = /^#[0-9a-f]{6}$/i;

type Result = { error?: string };

function refreshAll() {
  revalidatePath("/", "layout");
}

// 가계부 이름 변경 (소유자만: RLS 에서도 막혀 있음)
export async function updateHouseholdName(name: string): Promise<Result> {
  const trimmed = name.trim().slice(0, 30);
  if (!trimmed) return { error: "이름을 입력해 주세요." };
  const { supabase, householdId, user, members } = await requireHousehold();
  if (members.find((m) => m.user_id === user.id)?.role !== "owner") return { error: "가계부를 만든 사람만 바꿀 수 있어요." };
  const { error } = await supabase.from("households").update({ name: trimmed }).eq("id", householdId);
  if (error) return { error: error.message };
  refreshAll();
  return {};
}

// 내 이름(닉네임) 변경
export async function updateNickname(nickname: string): Promise<Result> {
  const trimmed = nickname.trim().slice(0, 20);
  if (!trimmed) return { error: "이름을 입력해 주세요." };
  const { supabase, householdId, user } = await requireHousehold();
  const { error } = await supabase
    .from("household_members").update({ nickname: trimmed })
    .eq("household_id", householdId).eq("user_id", user.id);
  if (error) return { error: error.message };
  refreshAll();
  return {};
}

// ---------------------------------------------------------------- 가입을 허용할 이메일 (만든 사람만: DB 함수에서 검사)
export async function addAllowedEmail(email: string): Promise<Result> {
  const { supabase } = await requireHousehold();
  const { error } = await supabase.rpc("add_allowed_email", { p_email: email });
  if (error) return { error: error.message };
  refreshAll();
  return {};
}
export async function removeAllowedEmail(email: string): Promise<Result> {
  const { supabase } = await requireHousehold();
  const { error } = await supabase.rpc("remove_allowed_email", { p_email: email });
  if (error) return { error: error.message };
  refreshAll();
  return {};
}

// ---------------------------------------------------------------- 지출/수입 분류 (대분류-소분류)
const cleanIcon = (icon: string) => [...icon.trim()].slice(0, 2).join("");

async function addCategory(type: string, name: string, color: string, icon: string, parentId: string | null): Promise<Result> {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) return { error: "이름을 입력해 주세요." };
  const { supabase, householdId } = await requireHousehold();

  let catType = type;
  let catColor = color;
  if (parentId) {
    if (!UUID.test(parentId)) return { error: "잘못된 요청이에요." };
    const { data: parent } = await supabase.from("categories").select("type, color, parent_id").eq("household_id", householdId).eq("id", parentId).maybeSingle();
    if (!parent || parent.parent_id) return { error: "대분류를 다시 선택해 주세요." };
    catType = parent.type;
    catColor = parent.color;
  } else {
    if (!["income", "expense"].includes(type)) return { error: "종류를 선택해 주세요." };
    if (!COLOR.test(color)) return { error: "색을 다시 골라 주세요." };
  }

  let q = supabase.from("categories").select("sort_order").eq("household_id", householdId).eq("type", catType);
  q = parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null);
  const { data: last } = await q.order("sort_order", { ascending: false }).limit(1).maybeSingle();

  const { error } = await supabase.from("categories").insert({
    household_id: householdId, type: catType, name: trimmed, color: catColor, icon: parentId ? "" : cleanIcon(icon),
    parent_id: parentId, sort_order: (last?.sort_order ?? 0) + 1,
  });
  if (error) return { error: error.message };
  refreshAll();
  return {};
}

export async function addExpenseMajor(name: string, icon: string, color: string): Promise<Result> {
  return addCategory("expense", name, color, icon, null);
}
export async function addIncomeMajor(name: string, icon: string, color: string): Promise<Result> {
  return addCategory("income", name, color, icon, null);
}
export async function addSubCategory(parentId: string, name: string): Promise<Result> {
  return addCategory("", name, "#8E8E93", "", parentId);
}

// 이름·아이콘·색 변경 (대분류 색을 바꾸면 소분류 색도 함께)
export async function updateCategory(id: string, name: string, icon: string, color: string): Promise<Result> {
  const trimmed = name.trim().slice(0, 20);
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!trimmed) return { error: "이름을 입력해 주세요." };
  const { supabase, householdId } = await requireHousehold();
  const { data: cat } = await supabase.from("categories").select("parent_id").eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!cat) return { error: "이미 지워졌어요." };

  const patch: Record<string, string> = { name: trimmed };
  if (!cat.parent_id) {
    if (!COLOR.test(color)) return { error: "색을 다시 골라 주세요." };
    patch.color = color;
    patch.icon = cleanIcon(icon);
  }
  const { error } = await supabase.from("categories").update(patch).eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  if (!cat.parent_id) await supabase.from("categories").update({ color }).eq("household_id", householdId).eq("parent_id", id);
  refreshAll();
  return {};
}

// 삭제
//   소분류: 그 소분류 내역·반복 내역은 대분류로 옮김
//   대분류: 소분류까지 함께 지우고, 내역은 미분류가 됨
export async function deleteCategory(id: string): Promise<Result> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { data: cat } = await supabase.from("categories").select("id, parent_id").eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!cat) return { error: "이미 지워졌어요." };

  if (cat.parent_id) {
    for (const table of ["transactions", "recurring_rules"]) {
      const { error } = await supabase.from(table).update({ category_id: cat.parent_id }).eq("household_id", householdId).eq("category_id", id);
      if (error) return { error: error.message };
    }
  } else {
    const { data: subs } = await supabase.from("categories").select("id").eq("household_id", householdId).eq("parent_id", id);
    if (subs?.length) {
      const { error } = await supabase.from("categories").delete().eq("household_id", householdId).in("id", subs.map((s) => s.id));
      if (error) return { error: error.message };
    }
  }
  const { error } = await supabase.from("categories").delete().eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  refreshAll();
  return {};
}

// 순서 바꾸기
export async function moveCategory(id: string, dir: -1 | 1): Promise<Result> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { data: c } = await supabase.from("categories").select("id, type, parent_id").eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!c) return {};
  let q = supabase.from("categories").select("id").eq("household_id", householdId).eq("type", c.type);
  q = c.parent_id ? q.eq("parent_id", c.parent_id) : q.is("parent_id", null);
  const { data: siblings } = await q.order("sort_order").order("name");
  const list = siblings ?? [];
  const i = list.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return {};
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((s, k) => supabase.from("categories").update({ sort_order: k + 1 }).eq("id", s.id).eq("household_id", householdId)));
  refreshAll();
  return {};
}
