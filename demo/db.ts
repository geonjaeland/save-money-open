// 앱이 쓰는 만큼만 흉내 낸 작은 데이터베이스. 새로 고치면 처음 예시로 돌아갑니다.
import { todayKST } from "@/lib/format";
import { seed } from "./seed";

export type Row = Record<string, any>;
type Test = (r: Row) => boolean;
type Result = { data: any; error: { message: string } | null; count: number | null };

const tables = seed(todayKST()) as Record<string, Row[]>;
const now = () => new Date().toISOString();

const DEFAULTS: Record<string, () => Row> = {
  accounts: () => ({ owner_id: null, initial_balance: 0, group_id: null, note: null, maturity_date: null, archived_at: null }),
  categories: () => ({ icon: "", color: "#8E8E93", sort_order: 0, parent_id: null }),
  asset_groups: () => ({ sort_order: 0, parent_id: null }),
  plan_categories: () => ({ icon: "", color: "#8E8E93", sort_order: 0, parent_id: null }),
  plans: () => ({ member_id: null, category_id: null, sort_order: 0, end_month: null }),
  transactions: () => ({ to_account_id: null, category_id: null, memo: null, recurring_id: null, created_by: db.me }),
  recurring_rules: () => ({ to_account_id: null, category_id: null, memo: null, end_month: null, last_month: null, active: true, created_by: db.me }),
};

// 지울 때 연결된 것들: [표, 칸, 어떻게]
const LINKS: Record<string, [string, string, "null" | "cascade" | "restrict"][]> = {
  accounts: [["transactions", "account_id", "restrict"], ["transactions", "to_account_id", "restrict"], ["recurring_rules", "account_id", "cascade"], ["recurring_rules", "to_account_id", "cascade"]],
  categories: [["categories", "parent_id", "null"], ["transactions", "category_id", "null"], ["recurring_rules", "category_id", "null"]],
  asset_groups: [["asset_groups", "parent_id", "cascade"], ["accounts", "group_id", "null"]],
  plan_categories: [["plan_categories", "parent_id", "cascade"], ["plans", "category_id", "null"]],
  recurring_rules: [["transactions", "recurring_id", "null"]],
};

function remove(table: string, rows: Row[]) {
  const ids = new Set(rows.map((r) => r.id));
  const links = LINKS[table] ?? [];
  if (links.some(([t, col, how]) => how === "restrict" && tables[t].some((r) => ids.has(r[col])))) throw new Error("연결된 내역이 있어서 지울 수 없어요.");
  tables[table] = tables[table].filter((r) => !rows.includes(r));
  for (const [t, col, how] of links) {
    const hit = tables[t].filter((r) => ids.has(r[col]));
    if (how === "cascade" && hit.length) remove(t, hit);
    if (how === "null") hit.forEach((r) => { r[col] = null; });
  }
}

function read(table: string): Row[] {
  if (table !== "account_balances") {
    if (!tables[table]) throw new Error(`체험판에 없는 표예요: ${table}`);
    return tables[table];
  }
  const sum = new Map<string, number>();
  const add = (id: string, n: number) => sum.set(id, (sum.get(id) ?? 0) + n);
  for (const t of tables.transactions) {
    add(t.account_id, t.type === "income" ? t.amount : -t.amount);
    if (t.type === "transfer") add(t.to_account_id, t.amount);
  }
  return tables.accounts.map((a) => ({ ...a, balance: a.initial_balance + (sum.get(a.id) ?? 0) }));
}

const cmp = (a: any, b: any) => (a === b ? 0 : a === null || a === undefined ? 1 : b === null || b === undefined ? -1 : a < b ? -1 : 1);

// "a.eq.1,b.in.(2,3),memo.ilike.*말*"
function parseOr(text: string): Test {
  const tests = [...text.matchAll(/(\w+)\.(eq|in|ilike)\.(\([^)]*\)|[^,]*)/g)].map(([, col, op, v]): Test => {
    if (op === "eq") return (r) => String(r[col]) === v;
    if (op === "in") { const set = new Set(v.slice(1, -1).split(",")); return (r) => set.has(r[col]); }
    const word = v.replace(/^\*|\*$/g, "").toLowerCase();
    return (r) => String(r[col] ?? "").toLowerCase().includes(word);
  });
  return (r) => tests.some((t) => t(r));
}

class Query implements PromiseLike<Result> {
  private tests: Test[] = [];
  private sorts: [string, boolean][] = [];
  private from = 0;
  private to = Infinity;
  private one: "" | "single" | "maybe" = "";
  private op: "select" | "insert" | "update" | "delete" = "select";
  private body: any;
  private columns = "*";
  private opts: { count?: string; head?: boolean } = {};
  constructor(private table: string) {}

  select(columns = "*", opts = {}) { this.columns = columns; this.opts = opts; return this; }
  insert(body: Row | Row[]) { this.op = "insert"; this.body = body; return this; }
  update(body: Row) { this.op = "update"; this.body = body; return this; }
  delete() { this.op = "delete"; return this; }

  private where(t: Test) { this.tests.push(t); return this; }
  eq(c: string, v: any) { return this.where((r) => r[c] === v); }
  neq(c: string, v: any) { return this.where((r) => r[c] !== null && r[c] !== v); }
  gt(c: string, v: any) { return this.where((r) => r[c] !== null && r[c] > v); }
  gte(c: string, v: any) { return this.where((r) => r[c] !== null && r[c] >= v); }
  lt(c: string, v: any) { return this.where((r) => r[c] !== null && r[c] < v); }
  lte(c: string, v: any) { return this.where((r) => r[c] !== null && r[c] <= v); }
  in(c: string, v: any[]) { return this.where((r) => v.includes(r[c])); }
  is(c: string, v: any) { return this.where((r) => (r[c] ?? null) === v); }
  not(c: string, _is: "is", v: any) { return this.where((r) => (r[c] ?? null) !== v); }
  or(text: string) { return this.where(parseOr(text)); }

  order(c: string, o: { ascending?: boolean } = {}) { this.sorts.push([c, o.ascending !== false]); return this; }
  limit(n: number) { this.to = this.from + n - 1; return this; }
  range(a: number, b: number) { this.from = a; this.to = b; return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }

  private run(): Result {
    let rows: Row[];
    if (this.op === "insert") {
      rows = [this.body].flat().map((b: Row) => ({ id: crypto.randomUUID(), created_at: now(), ...DEFAULTS[this.table]?.(), ...b }));
      read(this.table).push(...rows);
    } else {
      rows = read(this.table).filter((r) => this.tests.every((t) => t(r)));
      if (this.op === "update") rows.forEach((r) => Object.assign(r, this.body));
      if (this.op === "delete") remove(this.table, rows);
    }
    const count = this.opts.count ? rows.length : null;
    if (this.opts.head) return { data: null, error: null, count };
    rows = rows.slice().sort((a, b) => {
      for (const [c, up] of this.sorts) { const d = cmp(a[c], b[c]); if (d) return up ? d : -d; }
      return 0;
    }).slice(this.from, this.to + 1).map((r) => ({ ...r }));
    if (this.table === "household_members" && this.columns.includes("households(")) {
      rows.forEach((r) => { r.households = { ...tables.households[0], household_members: tables.household_members.map((m) => ({ ...m })) }; });
    }
    // 진짜처럼 요청한 칸만 돌려줌
    if (this.columns !== "*" && !this.columns.includes("(")) {
      const cols = this.columns.split(",").map((c) => c.trim());
      rows = rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]])));
    }
    if (!this.one) return { data: rows, error: null, count };
    if (!rows.length && this.one === "single") return { data: null, error: { message: "찾을 수 없어요." }, count };
    return { data: rows[0] ?? null, error: null, count };
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => {
      try { return this.run(); } catch (e) { return { data: null, error: { message: (e as Error).message }, count: null }; }
    }).then(ok, no);
  }
}

// 001_init.sql 의 apply_recurring 과 같은 규칙
function applyRecurring() {
  const today = todayKST();
  const next = (m: string) => { const [y, k] = m.split("-").map(Number); return k === 12 ? `${y + 1}-01-01` : `${y}-${String(k + 1).padStart(2, "0")}-01`; };
  for (const r of tables.recurring_rules.filter((x) => x.active)) {
    let m: string = r.last_month ? next(r.last_month) : r.start_month;
    if (m < r.start_month) m = r.start_month;
    while (m <= today && (!r.end_month || m <= r.end_month)) {
      const [y, k] = m.split("-").map(Number);
      const day = Math.min(r.day_of_month, new Date(y, k, 0).getDate());
      const date = `${m.slice(0, 8)}${String(day).padStart(2, "0")}`;
      if (date > today) break;
      if (!tables.transactions.some((t) => t.recurring_id === r.id && t.date === date)) {
        tables.transactions.push({
          id: crypto.randomUUID(), created_at: now(), household_id: r.household_id, date, type: r.type, amount: r.amount,
          account_id: r.account_id, to_account_id: r.to_account_id, category_id: r.type === "transfer" ? null : r.category_id,
          memo: r.memo, created_by: r.created_by, recurring_id: r.id,
        });
      }
      r.last_month = m;
      m = next(m);
    }
  }
}

export const db = {
  me: tables.household_members[0].user_id as string,
  email: "minsu@example.com",
  from: (table: string) => new Query(table),
  async rpc(name: string, args: Record<string, string> = {}) {
    const emails = tables.allowed_emails;
    const email = (args.p_email ?? "").trim().toLowerCase();
    if (name === "apply_recurring") applyRecurring();
    else if (name === "list_allowed_emails") return { data: emails.map((e) => e.email), error: null };
    else if (name === "add_allowed_email") {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { data: null, error: { message: "이메일 주소를 확인해 주세요" } };
      if (!emails.some((e) => e.email === email)) emails.push({ email });
    } else if (name === "remove_allowed_email") {
      tables.allowed_emails = emails.filter((e) => e.email !== email);
      tables.household_members = tables.household_members.filter((m) => m.email !== email);
    } else return { data: null, error: { message: `체험판에 없는 기능이에요: ${name}` } };
    return { data: null, error: null };
  },
};
