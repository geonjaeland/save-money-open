// 반복 내역의 달 계산 (서버·화면 공용). 달은 모두 "YYYY-MM"

export type ResumeRule = { last_month: string | null; start_month: string; end_month: string | null; day_of_month: number };

export function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// 아직 기록하지 않은 첫 달 (마지막 기록 다음 달과 시작 달 중 늦은 쪽)
export function firstPending(r: Pick<ResumeRule, "last_month" | "start_month">) {
  const start = r.start_month.slice(0, 7);
  const next = r.last_month ? addMonths(r.last_month.slice(0, 7), 1) : start;
  return next > start ? next : start;
}

// 끝나는 달까지 다 기록해서 이미 끝난 반복인지
export function isFinished(r: Pick<ResumeRule, "last_month" | "start_month" | "end_month">) {
  return !!r.end_month && firstPending(r) > r.end_month.slice(0, 7);
}

// 다시 켤 때 고를 수 있는 달: 기록 안 한 첫 달 ~ 다음 달 (끝나는 달까지만)
export function resumeMonths(r: ResumeRule, thisMonth: string) {
  const first = firstPending(r);
  const nextMonth = addMonths(thisMonth, 1);
  const last = first > nextMonth ? first : nextMonth;
  const end = r.end_month?.slice(0, 7);
  const out: string[] = [];
  for (let m = first; m <= last && (!end || m <= end); m = addMonths(m, 1)) out.push(m);
  return out;
}

// from 달부터 다시 켜면 바로 기록되는 달들 (날짜가 이미 된 달)
export function dueMonths(r: ResumeRule, from: string, today: string) {
  return resumeMonths(r, today.slice(0, 7)).filter((m) => {
    if (m < from) return false;
    const [y, mm] = m.split("-").map(Number);
    const day = Math.min(r.day_of_month, new Date(Date.UTC(y, mm, 0)).getUTCDate());
    return `${m}-${String(day).padStart(2, "0")}` <= today;
  });
}
