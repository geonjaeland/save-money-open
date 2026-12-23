import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./data";

// 신용카드 월별 사용액 (결제 기간: 매월 1일 ~ 말일)
//   사용     = 그 달 이 카드로 쓴 지출
//   환불     = 그 달 이 카드로 들어온 수입 (취소·환불·카드할인)
//   선결제   = 그 달 이 카드로 미리 낸 돈 (메모에 '선결제'·'즉시결제')
//   청구액   = 사용 − 환불 − 선결제  → 다음 달에 실제로 빠져나갈 카드값
//   납부     = 그 달 다른 계좌에서 이 카드로 낸 카드값 (선결제 제외)
export type CardMonth = {
  month: string; spent: number; refund: number; prepaid: number; billed: number; paid: number; count: number;
};

export const PREPAY = /선결제|즉시결제/;
export const PREPAY_TAG = "[선결제]";

const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

export function lastMonths(thisMonth: string, n: number) {
  const [y, m] = thisMonth.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return ym(d.getUTCFullYear(), d.getUTCMonth() + 1);
  });
}

type Row = { date: string; type: string; amount: number; account_id: string; to_account_id: string | null; memo: string | null };

export async function cardMonthly(supabase: SupabaseClient, householdId: string, cardIds: string[], thisMonth: string, n = 12) {
  const months = lastMonths(thisMonth, n); // 최근 달부터
  const start = `${months[months.length - 1]}-01`;
  const ids = cardIds.join(",");
  const rows = cardIds.length
    ? await fetchAll<Row>((from, to) =>
        supabase.from("transactions").select("date, type, amount, account_id, to_account_id, memo")
          .eq("household_id", householdId).gte("date", start)
          .or(`account_id.in.(${ids}),to_account_id.in.(${ids})`)
          .order("date").order("id").range(from, to) as never)
    : [];

  // 카드별 → 달별
  const out = new Map<string, Map<string, CardMonth>>();
  for (const id of cardIds) {
    out.set(id, new Map(months.map((m) => [m, { month: m, spent: 0, refund: 0, prepaid: 0, billed: 0, paid: 0, count: 0 }])));
  }
  for (const r of rows) {
    const m = r.date.slice(0, 7);
    if (r.type === "transfer" && r.to_account_id && out.has(r.to_account_id)) {
      const e = out.get(r.to_account_id)!.get(m);
      if (e) {
        if (PREPAY.test(r.memo ?? "")) e.prepaid += r.amount;
        else e.paid += r.amount;
      }
    }
    const e = out.get(r.account_id)?.get(m);
    if (!e) continue;
    if (r.type === "expense") { e.spent += r.amount; e.count += 1; }
    else if (r.type === "income") e.refund += r.amount;
  }
  for (const byMonth of out.values()) for (const e of byMonth.values()) e.billed = e.spent - e.refund - e.prepaid;
  return { months, byCard: out };
}
