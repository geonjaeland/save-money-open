"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { UUID } from "@/lib/data";

export type ActionState = { error?: string; ok?: string; at?: number };
type Result = { error?: string; message?: string };

const KINDS = ["cash", "bank", "card", "savings", "investment", "loan"];
const signedInt = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  const n = Number(s.replace(/[^0-9]/g, "")) || 0;
  return s.startsWith("-") ? -n : n;
};
const refresh = () => revalidatePath("/", "layout");

// ---------------------------------------------------------------- 계좌 · 카드
// 저장 (id 가 있으면 수정). 분류(group)를 고르면 종류(type)는 분류를 따라감
export async function saveAccount(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, householdId, members } = await requireHousehold();
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim().slice(0, 30);
  const groupId = String(fd.get("group_id") ?? "");
  const ownerId = String(fd.get("owner_id") ?? "");
  const initial = signedInt(fd.get("initial_balance"));
  const note = String(fd.get("note") ?? "").trim().slice(0, 200);
  const maturity = String(fd.get("maturity_date") ?? "");
  if (maturity && !/^\d{4}-\d{2}-\d{2}$/.test(maturity)) return { error: "만기일을 확인해 주세요." };

  if (id && !UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!name) return { error: "이름을 입력해 주세요." };
  if (!UUID.test(groupId)) return { error: "분류를 선택해 주세요." };
  if (ownerId && !members.some((m) => m.user_id === ownerId)) return { error: "사용자를 다시 선택해 주세요." };
  if (!Number.isSafeInteger(initial)) return { error: "금액을 확인해 주세요." };

  const { data: group } = await supabase.from("asset_groups").select("id, kind").eq("household_id", householdId).eq("id", groupId).maybeSingle();
  if (!group || !KINDS.includes(group.kind)) return { error: "분류를 다시 선택해 주세요." };

  const row = { name, type: group.kind, group_id: group.id, owner_id: ownerId || null, initial_balance: initial, note: note || null,
    maturity_date: ["savings", "investment"].includes(group.kind) && maturity ? maturity : null };
  const { data, error } = id
    ? await supabase.from("accounts").update(row).eq("id", id).eq("household_id", householdId).select("id").single()
    : await supabase.from("accounts").insert({ ...row, household_id: householdId }).select("id").single();
  if (error) return { error: error.message };
  refresh();
  redirect(id ? `/assets/${data.id}` : "/assets");
}

// 삭제: 내역이 없으면 완전히 삭제, 있으면 숨김(기록 보존)
export async function deleteAccount(id: string, note = ""): Promise<Result> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { count, error: countError } = await supabase
    .from("transactions").select("id", { count: "exact", head: true })
    .eq("household_id", householdId).or(`account_id.eq.${id},to_account_id.eq.${id}`);
  if (countError) return { error: countError.message };

  if (!count) {
    const { error } = await supabase.from("accounts").delete().eq("id", id).eq("household_id", householdId);
    if (error) return { error: error.message };
    refresh();
    redirect("/assets");
  }
  const { error } = await supabase.from("accounts").update({ archived_at: new Date().toISOString(), ...(note.trim() ? { note: note.trim().slice(0, 200) } : {}) }).eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  // 이 계좌를 쓰는 반복 내역은 멈춤
  await supabase.from("recurring_rules").update({ active: false }).eq("household_id", householdId).or(`account_id.eq.${id},to_account_id.eq.${id}`);
  refresh();
  return { message: `내역이 ${count}건 있어서 기록은 남기고 숨겼어요. 자산 화면 맨 아래 ‘숨긴 항목’에서 되살릴 수 있어요.` };
}

export async function restoreAccount(id: string): Promise<Result> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { error } = await supabase.from("accounts").update({ archived_at: null }).eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  refresh();
  return { message: "되살렸어요." };
}

// ---------------------------------------------------------------- 계좌 간 이체
export async function transferMoney(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, householdId } = await requireHousehold();
  const from = String(fd.get("from") ?? "");
  const to = String(fd.get("to") ?? "");
  const amount = Number(String(fd.get("amount") ?? "").replace(/[^0-9]/g, ""));
  const date = String(fd.get("date") ?? "");
  const rawMemo = String(fd.get("memo") ?? "").trim().slice(0, 180);
  // 카드 선결제: 메모 앞에 [선결제] 를 붙여 카드값 계산에서 그 달 청구액에서 뺌
  const memo = fd.get("prepay") === "on" && !/선결제/.test(rawMemo) ? `[선결제] ${rawMemo}`.trim() : rawMemo;

  if (!UUID.test(from) || !UUID.test(to)) return { error: "보내는 계좌와 받는 계좌를 선택해 주세요." };
  if (from === to) return { error: "서로 다른 계좌를 선택해 주세요." };
  if (!amount || !Number.isSafeInteger(amount)) return { error: "금액을 입력해 주세요." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "날짜를 확인해 주세요." };

  const { data: found } = await supabase.from("accounts").select("id, name")
    .eq("household_id", householdId).is("archived_at", null).in("id", [from, to]);
  if (!found || found.length !== 2) return { error: "계좌를 다시 선택해 주세요." };

  const { error } = await supabase.from("transactions").insert({
    household_id: householdId, type: "transfer", amount, date, account_id: from, to_account_id: to, memo: memo || null,
  });
  if (error) return { error: error.message };
  const nameOf = (id: string) => found.find((a) => a.id === id)?.name;
  refresh();
  return { ok: `${nameOf(from)} → ${nameOf(to)} ${amount.toLocaleString("ko-KR")}원 옮겼어요.`, at: Date.now() };
}

// ---------------------------------------------------------------- 자산 분류 (대분류-소분류)
export async function addGroup(name: string, kind: string, parentId: string | null): Promise<Result> {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) return { error: "이름을 입력해 주세요." };
  const { supabase, householdId } = await requireHousehold();

  let groupKind = kind;
  if (parentId) {
    if (!UUID.test(parentId)) return { error: "잘못된 요청이에요." };
    const { data: parent } = await supabase.from("asset_groups").select("kind, parent_id").eq("household_id", householdId).eq("id", parentId).maybeSingle();
    if (!parent || parent.parent_id) return { error: "대분류를 다시 선택해 주세요." };
    groupKind = parent.kind;
  } else if (!KINDS.includes(kind)) return { error: "종류를 선택해 주세요." };

  let q = supabase.from("asset_groups").select("sort_order").eq("household_id", householdId);
  q = parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null);
  const { data: last } = await q.order("sort_order", { ascending: false }).limit(1).maybeSingle();

  const { error } = await supabase.from("asset_groups").insert({
    household_id: householdId, name: trimmed, kind: groupKind, parent_id: parentId, sort_order: (last?.sort_order ?? 0) + 1,
  });
  if (error) return { error: error.message };
  refresh();
  return {};
}

export async function renameGroup(id: string, name: string): Promise<Result> {
  const trimmed = name.trim().slice(0, 20);
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!trimmed) return { error: "이름을 입력해 주세요." };
  const { supabase, householdId } = await requireHousehold();
  const { error } = await supabase.from("asset_groups").update({ name: trimmed }).eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  refresh();
  return {};
}

// 소분류 삭제 → 그 안의 계좌는 대분류로. 대분류 삭제 → 같은 종류의 다른 대분류로 (없으면 분류 없음)
export async function deleteGroup(id: string): Promise<Result> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { data: g } = await supabase.from("asset_groups").select("id, kind, parent_id").eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!g) return { error: "이미 지워졌어요." };

  if (g.parent_id) {
    const { error } = await supabase.from("accounts").update({ group_id: g.parent_id }).eq("household_id", householdId).eq("group_id", id);
    if (error) return { error: error.message };
  } else {
    const { data: subs } = await supabase.from("asset_groups").select("id").eq("household_id", householdId).eq("parent_id", id);
    const ids = [id, ...(subs ?? []).map((s) => s.id)];
    const { data: other } = await supabase.from("asset_groups").select("id")
      .eq("household_id", householdId).eq("kind", g.kind).is("parent_id", null).neq("id", id).order("sort_order").limit(1).maybeSingle();
    const { error } = await supabase.from("accounts").update({ group_id: other?.id ?? null }).eq("household_id", householdId).in("group_id", ids);
    if (error) return { error: error.message };
  }
  const { error } = await supabase.from("asset_groups").delete().eq("id", id).eq("household_id", householdId);
  if (error) return { error: error.message };
  refresh();
  return {};
}

// 순서 바꾸기 (위/아래)
export async function moveGroup(id: string, dir: -1 | 1): Promise<Result> {
  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  const { supabase, householdId } = await requireHousehold();
  const { data: g } = await supabase.from("asset_groups").select("id, parent_id").eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!g) return {};
  let q = supabase.from("asset_groups").select("id, sort_order").eq("household_id", householdId);
  q = g.parent_id ? q.eq("parent_id", g.parent_id) : q.is("parent_id", null);
  const { data: siblings } = await q.order("sort_order").order("created_at");
  const list = siblings ?? [];
  const i = list.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return {};
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((s, k) => supabase.from("asset_groups").update({ sort_order: k + 1 }).eq("id", s.id).eq("household_id", householdId)));
  refresh();
  return {};
}

// 분류 편집기(TreeEditor)용
export async function groupAddSub(parentId: string, name: string): Promise<Result> {
  return addGroup(name, "", parentId);
}
export async function groupAddMajor(name: string, _icon: string, _color: string, kind: string): Promise<Result> {
  return addGroup(name, kind, null);
}
export async function groupUpdate(id: string, name: string): Promise<Result> {
  return renameGroup(id, name);
}

// ---------------------------------------------------------------- 만기 처리
// 이자 받기 → 다른 계좌로 이체 / 바로 사용(지출) → 잔액 0 이 되면 메모 남기고 숨김
export async function matureAccount(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, householdId } = await requireHousehold();
  const id = String(fd.get("id") ?? "");
  const date = String(fd.get("date") ?? "");
  const interest = Number(String(fd.get("interest") ?? "").replace(/[^0-9]/g, "")) || 0;
  const interestCat = String(fd.get("interest_category_id") ?? "");
  const used = Number(String(fd.get("used") ?? "").replace(/[^0-9]/g, "")) || 0;
  const usedCat = String(fd.get("used_category_id") ?? "");
  const usedMemo = String(fd.get("used_memo") ?? "").trim().slice(0, 100);
  const memo = String(fd.get("memo") ?? "").trim().slice(0, 100);
  const toIds = fd.getAll("transfer_to").map(String);
  const toAmounts = fd.getAll("transfer_amount").map((v) => Number(String(v).replace(/[^0-9]/g, "")) || 0);

  if (!UUID.test(id)) return { error: "잘못된 요청이에요." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "처리 날짜를 확인해 주세요." };
  if (interestCat && !UUID.test(interestCat)) return { error: "이자 분류를 다시 골라 주세요." };
  if (usedCat && !UUID.test(usedCat)) return { error: "사용 분류를 다시 골라 주세요." };

  const transfers = toIds.map((to, i) => ({ to, amount: toAmounts[i] ?? 0 })).filter((t) => t.to || t.amount);
  for (const t of transfers) {
    if (!UUID.test(t.to) || t.to === id) return { error: "이체할 계좌를 골라 주세요." };
    if (!t.amount) return { error: "이체 금액을 적어 주세요." };
  }

  const { data: acc } = await supabase.from("account_balances").select("id, name, balance, archived_at")
    .eq("household_id", householdId).eq("id", id).maybeSingle();
  if (!acc || acc.archived_at) return { error: "이미 정리된 계좌예요." };

  const targetIds = [...new Set(transfers.map((t) => t.to))];
  const { data: targets } = targetIds.length
    ? await supabase.from("accounts").select("id, name").eq("household_id", householdId).is("archived_at", null).in("id", targetIds)
    : { data: [] as { id: string; name: string }[] };
  if ((targets ?? []).length !== targetIds.length) return { error: "이체할 계좌를 다시 골라 주세요." };

  const catIds = [interestCat, usedCat].filter(Boolean);
  if (catIds.length) {
    const { data: cats } = await supabase.from("categories").select("id").eq("household_id", householdId).in("id", catIds);
    if ((cats ?? []).length !== new Set(catIds).size) return { error: "분류를 다시 골라 주세요." };
  }

  const balance = Number(acc.balance);
  const out = transfers.reduce((s, t) => s + t.amount, 0) + used;
  const left = balance + interest - out;
  if (left !== 0) {
    return { error: left > 0 ? `아직 ${left.toLocaleString("ko-KR")}원이 남아요. 이체하거나 사용 금액에 넣어 주세요.` : `${(-left).toLocaleString("ko-KR")}원이 더 많아요. 금액을 확인해 주세요.` };
  }

  const rows: Record<string, unknown>[] = [];
  const base = { household_id: householdId, date, account_id: id };
  if (interest) rows.push({ ...base, type: "income", amount: interest, category_id: interestCat || null, memo: `${acc.name} 만기 이자` });
  for (const t of transfers) rows.push({ ...base, type: "transfer", amount: t.amount, to_account_id: t.to, memo: `${acc.name} 만기 이체` });
  if (used) rows.push({ ...base, type: "expense", amount: used, category_id: usedCat || null, memo: usedMemo || `${acc.name} 만기금 사용` });
  if (rows.length) {
    const { error } = await supabase.from("transactions").insert(rows); // 한 번에 (전부 성공하거나 전부 실패)
    if (error) return { error: error.message };
  }

  const nameOf = (x: string) => targets?.find((a) => a.id === x)?.name ?? "?";
  const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
  const note = [
    `만기 해지 · ${date}`,
    interest ? `이자 ${won(interest)}` : "",
    ...transfers.map((t) => `${nameOf(t.to)}(으)로 ${won(t.amount)}`),
    used ? `사용 ${won(used)}${usedMemo ? `(${usedMemo})` : ""}` : "",
    memo,
  ].filter(Boolean).join(" · ").slice(0, 200);

  const { error } = await supabase.from("accounts").update({ archived_at: new Date().toISOString(), note })
    .eq("id", id).eq("household_id", householdId);
  if (error) return { error: `내역은 기록했지만 숨기기에 실패했어요: ${error.message}` };
  // 이 계좌로 넣던 자동 이체 등 반복 내역은 멈춤
  await supabase.from("recurring_rules").update({ active: false }).eq("household_id", householdId).or(`account_id.eq.${id},to_account_id.eq.${id}`);

  refresh();
  redirect(`/assets/${id}`);
}

// ---------------------------------------------------------------- 카드 대금결제
// 통장 → 카드 이체로 카드값 결제. 앱 청구액보다 적게 냈으면 남은 금액을 카드할인으로 처리할 수 있음
//   (카드할인은 청구 달 말일에 카드 '수입'으로 기록 → 그 달 청구액이 실제 낸 금액과 같아짐)
export async function payCard(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, householdId } = await requireHousehold();
  const cardId = String(fd.get("card_id") ?? "");
  const from = String(fd.get("from") ?? "");
  const billMonth = String(fd.get("bill_month") ?? "");
  const date = String(fd.get("date") ?? "");
  const amount = Number(String(fd.get("amount") ?? "").replace(/[^0-9]/g, "")) || 0;
  const leftover = String(fd.get("leftover") ?? ""); // "discount" | "keep"

  if (!UUID.test(cardId) || !UUID.test(from)) return { error: "카드와 결제 계좌를 골라 주세요." };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(billMonth)) return { error: "몇 월 카드값인지 골라 주세요." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "결제 날짜를 확인해 주세요." };
  if (!amount || !Number.isSafeInteger(amount)) return { error: "결제 금액을 적어 주세요." };

  const { data: accs } = await supabase.from("accounts").select("id, name, type")
    .eq("household_id", householdId).is("archived_at", null).in("id", [cardId, from]);
  const card = accs?.find((a) => a.id === cardId);
  const bank = accs?.find((a) => a.id === from);
  if (!card || card.type !== "card") return { error: "카드를 다시 골라 주세요." };
  if (!bank || bank.id === card.id) return { error: "결제할 계좌를 다시 골라 주세요." };

  // 그 달 청구액과 이미 낸 금액 (서버에서 다시 계산)
  const { cardMonthly } = await import("@/lib/card");
  const [y, m] = billMonth.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const { byCard } = await cardMonthly(supabase, householdId, [cardId], next, 2);
  const bill = byCard.get(cardId)!.get(billMonth)!;
  const alreadyPaid = byCard.get(cardId)!.get(next)!.paid;
  const prepayNow = date.slice(0, 7) === billMonth;
  const remain = prepayNow ? 0 : bill.billed - alreadyPaid - amount; // 이번 달 사용분 선결제는 남은 금액 처리 안 함

  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const label = `${Number(billMonth.slice(5))}월 카드값`;
  const rows: Record<string, unknown>[] = [{
    household_id: householdId, type: "transfer", amount, date, account_id: from, to_account_id: cardId,
    // 그 달 사용분을 같은 달에 내면 선결제 (그 달 청구액에서 미리 뺌)
    memo: date.slice(0, 7) === billMonth ? `[선결제] ${label} 결제` : `${label} 결제`,
  }];
  if (remain > 0 && leftover === "discount") {
    const { data: cat } = await supabase.from("categories").select("id")
      .eq("household_id", householdId).eq("type", "income").is("parent_id", null).in("name", ["기타 수입", "기타"]).limit(1).maybeSingle();
    rows.push({
      household_id: householdId, type: "income", amount: remain, date: `${billMonth}-${String(lastDay).padStart(2, "0")}`,
      account_id: cardId, category_id: cat?.id ?? null, memo: `카드할인 (${label})`,
    });
  }
  const { error } = await supabase.from("transactions").insert(rows); // 한 번에 (전부 성공하거나 전부 실패)
  if (error) return { error: error.message };

  refresh();
  const msg = [`${bank.name} → ${card.name} ${amount.toLocaleString("ko-KR")}원 결제했어요.`];
  if (remain > 0) msg.push(leftover === "discount" ? `남은 ${remain.toLocaleString("ko-KR")}원은 카드할인으로 처리했어요.` : `아직 ${remain.toLocaleString("ko-KR")}원이 남아 있어요.`);
  if (remain < 0) msg.push(`청구액보다 ${(-remain).toLocaleString("ko-KR")}원 더 냈어요.`);
  return { ok: msg.join(" "), at: Date.now() };
}
