// 금액: 12345 → "12,345원"
export function won(amount: number) {
  return `${amount.toLocaleString("ko-KR")}원`;
}

// 한국 시간 기준 오늘 날짜 "2026-12-07"
export function todayKST() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
}

// "2026-12" → { start: "2026-12-01", end: "2027-01-01", prev: "2026-11", next: "2027-01" }
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const fmt = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}`;
  const prev = m === 1 ? fmt(y - 1, 12) : fmt(y, m - 1);
  const next = m === 12 ? fmt(y + 1, 1) : fmt(y, m + 1);
  return { start: `${month}-01`, end: `${next}-01`, prev, next };
}

// "2026-12-07" → "12월 7일 (월)"
export function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00`);
  const w = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${w})`;
}

// URL 의 ?month= 값을 검사하고, 없거나 이상하면 이번 달
export function pickMonth(param?: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(param ?? "") ? param! : todayKST().slice(0, 7);
}

// "2026-12" → "2026년 12월"
export function monthLabel(month: string) {
  const [y, m] = month.split("-");
  return `${y}년 ${Number(m)}월`;
}

// 입력칸용: "12a345" → "12,345"
export function commaDigits(value: string) {
  const digits = value.replace(/[^0-9]/g, "").slice(0, 15);
  return digits ? Number(digits).toLocaleString("ko-KR") : "";
}

// 부호 붙인 금액: +12,345 / -12,345
export function signedWon(amount: number) {
  return `${amount > 0 ? "+" : amount < 0 ? "-" : ""}${Math.abs(amount).toLocaleString("ko-KR")}원`;
}

// 짧은 금액: 12,345,678 → "1,235만"
export function shortWon(amount: number) {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 100_000_000) return `${sign}${(abs / 100_000_000).toFixed(abs >= 1_000_000_000 ? 0 : 1)}억`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 10_000).toLocaleString("ko-KR")}만`;
  return `${sign}${abs.toLocaleString("ko-KR")}`;
}

// 입력칸: 앞의 - 를 허용하는 금액 (대출·카드 시작 잔액용)
export function commaSigned(value: string) {
  const neg = value.trim().startsWith("-");
  const d = commaDigits(value);
  return d ? `${neg ? "-" : ""}${d}` : neg ? "-" : "";
}
