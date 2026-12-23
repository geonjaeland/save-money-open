// 기간별 내역 CSV 다운로드 (로그인한 가족만 — RLS 로도 막혀 있음)
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildTree, type Category } from "@/lib/categories";
import { fetchAll, type Tx } from "@/lib/data";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TYPE_LABEL: Record<string, string> = { income: "수입", expense: "지출", transfer: "이체" };

// 엑셀이 수식으로 읽지 않도록 (= + - @ 로 시작하는 글자 앞에 ')
function cell(v: string | number | null | undefined) {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const from = sp.get("from") ?? "";
  const to = sp.get("to") ?? "";
  const type = sp.get("type") ?? "";
  if (!DATE.test(from) || !DATE.test(to) || to < from) return new NextResponse("기간을 확인해 주세요.", { status: 400 });
  if (type && !TYPE_LABEL[type]) return new NextResponse("구분을 확인해 주세요.", { status: 400 });

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const uid = auth?.claims?.sub;
  if (!uid) return new NextResponse("로그인이 필요해요.", { status: 401 });

  const { data: member } = await supabase.from("household_members").select("household_id").eq("user_id", uid).limit(1).maybeSingle();
  if (!member) return new NextResponse("가계부가 없어요.", { status: 403 });
  const hid = member.household_id as string;

  try {
    const [{ data: cats }, { data: accounts }, { data: members }, txs] = await Promise.all([
      supabase.from("categories").select("id, name, type, color, icon, parent_id, sort_order").eq("household_id", hid),
      supabase.from("accounts").select("id, name").eq("household_id", hid),
      supabase.from("household_members").select("user_id, nickname").eq("household_id", hid),
      fetchAll<Tx>((a, b) => {
        let q = supabase.from("transactions").select("id, date, type, amount, account_id, to_account_id, category_id, memo, created_by")
          .eq("household_id", hid).gte("date", from).lte("date", to);
        if (type) q = q.eq("type", type);
        return q.order("date").order("created_at").order("id").range(a, b) as never;
      }),
    ]);

    const tree = buildTree((cats ?? []) as Category[]);
    const accName = new Map((accounts ?? []).map((a) => [a.id as string, a.name as string]));
    const who = new Map((members ?? []).map((m) => [m.user_id as string, m.nickname as string]));

    const lines = [["날짜", "구분", "대분류", "소분류", "금액", "결제수단", "받는 계좌", "메모", "작성자"].join(",")];
    for (const t of txs) {
      const c = t.category_id ? tree.byId.get(t.category_id) : undefined;
      const major = tree.majorOf(t.category_id);
      const sub = c && c.parent_id ? c.name : "";
      lines.push([
        cell(t.date),
        cell(TYPE_LABEL[t.type]),
        cell(t.type === "transfer" ? "" : major?.name ?? "미분류"),
        cell(sub),
        t.type === "expense" ? -t.amount : t.amount,
        cell(accName.get(t.account_id) ?? ""),
        cell(t.to_account_id ? accName.get(t.to_account_id) ?? "" : ""),
        cell(t.memo),
        cell(who.get(t.created_by) ?? ""),
      ].join(","));
    }

    const body = "﻿" + lines.join("\r\n") + "\r\n"; // BOM: 엑셀에서 한글이 깨지지 않게
    const name = `가계부_${from}_${to}.csv`;
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="household_${from}_${to}.csv"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return new NextResponse(`내보내기 실패: ${(e as Error).message}`, { status: 500 });
  }
}
