// 메모 자동완성: 예전에 적은 메모 모으기 · 찾기
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/data";

// 최근 내역부터 겹치지 않게 (최근 3000건까지)
export async function loadMemos(supabase: SupabaseClient, householdId: string): Promise<string[]> {
  const rows = await fetchAll<{ memo: string }>((from, to) => supabase
    .from("transactions").select("memo").eq("household_id", householdId).not("memo", "is", null)
    .order("date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to) as never, 1000, 3000)
    .catch(() => []); // 추천을 못 가져와도 내역은 적을 수 있게
  return [...new Set(rows.map((r) => r.memo.trim()).filter(Boolean))];
}

// 한글을 자판으로 치는 순서대로 풀기: "연재" → "ㅇㅕㄴㅈㅐ"
// (치는 도중의 "여", "엱" 으로도 "연재월급" 을 찾기 위해)
const FIRST = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const MIDDLE = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const LAST = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];
const PAIRS: Record<string, string> = {
  ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ", ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ",
  ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ",
};
function keys(text: string) {
  return [...text.normalize("NFC").toLowerCase().replace(/\s+/g, "")].map((ch) => {
    const n = ch.charCodeAt(0) - 0xac00;
    const parts = n >= 0 && n < 11172 ? [FIRST[Math.floor(n / 588)], MIDDLE[Math.floor(n / 28) % 21], LAST[n % 28]] : [ch];
    return parts.map((p) => PAIRS[p] ?? p).join("");
  }).join("");
}

// 적은 글자로 시작하는 메모 먼저, 그다음 중간에 들어 있는 메모
export function matchMemos(memos: string[], text: string, max = 5): string[] {
  const q = keys(text);
  if (!q) return [];
  const starts: string[] = [];
  const inside: string[] = [];
  for (const m of memos) {
    if (m === text.trim()) continue;
    const at = keys(m).indexOf(q);
    if (at === 0) starts.push(m);
    else if (at > 0 && q.length > 1) inside.push(m);
  }
  return [...starts, ...inside].slice(0, max);
}
