// 체험판 예시 가족: 민수와 영희 (모두 지어낸 이름과 금액). 오늘을 기준으로 최근 6개월을 채웁니다.
declare const __EXPENSE__: [string, string, string, string[]][];
declare const __INCOME__: [string, string, string][];
declare const __ASSETS__: [string, string, string[]][];

type Row = Record<string, any>;

export function seed(today: string): Record<string, Row[]> {
  // 늘 같은 예시가 나오는 난수
  let s = 7;
  const rand = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const between = (a: number, b: number) => Math.round(a + rand() * (b - a));
  let n = 0;
  const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

  const [minsu, younghee, hid] = [uid(), uid(), uid()];
  const pad = (x: number) => String(x).padStart(2, "0");
  const [ty, tm] = today.split("-").map(Number);
  const month = (k: number) => { const d = new Date(Date.UTC(ty, tm - 1 + k, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`; };
  const dayAfter = (k: number) => new Date(Date.parse(`${today}T00:00:00Z`) + k * 86400000).toISOString().slice(0, 10);
  const base = { household_id: hid, created_at: `${month(-6)}T00:00:00.000Z` };

  const categories: Row[] = [];
  __EXPENSE__.forEach(([name, icon, color, subs], i) => {
    const id = uid();
    categories.push({ ...base, id, name, type: "expense", icon, color, sort_order: i + 1, parent_id: null });
    subs.forEach((sub, j) => categories.push({ ...base, id: uid(), name: sub, type: "expense", icon: "", color, sort_order: j + 1, parent_id: id }));
  });
  __INCOME__.forEach(([name, icon, color], i) => categories.push({ ...base, id: uid(), name, type: "income", icon, color, sort_order: i + 1, parent_id: null }));

  const asset_groups: Row[] = [];
  __ASSETS__.forEach(([name, kind, subs], i) => {
    const id = uid();
    asset_groups.push({ ...base, id, name, kind, sort_order: i + 1, parent_id: null });
    subs.forEach((sub, j) => asset_groups.push({ ...base, id: uid(), name: sub, kind, sort_order: j + 1, parent_id: id }));
  });

  const cat = (name: string, type = "expense") => {
    const hits = categories.filter((c) => c.name === name && c.type === type);
    const c = hits.find((x) => x.parent_id) ?? hits[0];
    if (!c) throw new Error(`예시 분류가 없어요: ${name}`);
    return c.id as string;
  };
  const account = (name: string, type: string, group: string, initial_balance: number, extra: Row = {}) => ({
    ...base, id: uid(), name, type, initial_balance, group_id: asset_groups.find((g) => g.name === group)!.id,
    owner_id: null, note: null, maturity_date: null, archived_at: null, ...extra,
  });
  const cash = account("현금", "cash", "현금", 180000);
  const living = account("생활비 통장", "bank", "계좌", 2400000);
  const salary = account("민수 급여통장", "bank", "계좌", 1500000, { owner_id: minsu });
  const card = account("생활카드", "card", "신용카드", 0);
  const travel = account("여행 적금", "savings", "적금", 3000000, { maturity_date: dayAfter(16), note: "가족 여행 자금" });
  const house = account("주택청약", "savings", "청약", 4200000, { owner_id: younghee });
  const deposit = account("비상금 예금", "savings", "예금", 5000000, { maturity_date: dayAfter(240) });
  const pension = account("연금저축", "investment", "연금", 6400000, { owner_id: minsu });
  const loan = account("전세대출", "loan", "전세대출", -80000000);
  const accounts = [cash, living, salary, card, travel, house, deposit, pension, loan];

  const transactions: Row[] = [];
  const add = (date: string, type: string, amount: number, from: Row, category_id: string | null, memo: string, by = minsu, to: Row | null = null) => {
    if (date > today) return;
    transactions.push({ id: uid(), household_id: hid, date, type, amount, account_id: from.id, to_account_id: to?.id ?? null, category_id, memo, created_by: by, recurring_id: null, created_at: "" });
  };
  // [분류, 메모, 최소, 최대(백 원), 결제수단, 누가, 날짜들]
  const spend: [string, string, number, number, Row, string, number[]][] = [
    ["식료품", "마트 장보기", 620, 1180, card, younghee, [1, 11, 22]], ["식료품", "동네 시장", 120, 340, cash, minsu, [7]],
    ["외식", "주말 외식", 380, 720, card, minsu, [6, 20]], ["배달", "저녁 배달", 210, 340, card, younghee, [4, 13, 26]],
    ["간식", "카페", 60, 140, card, minsu, [1, 9, 17, 27]], ["간식", "빵집", 80, 170, card, younghee, [12, 24]],
    ["주유", "주유", 550, 800, card, minsu, [8]], ["대중교통", "교통카드 충전", 300, 500, living, younghee, [2]],
    ["잡화", "생활용품", 90, 240, card, younghee, [16]], ["영화공연", "영화", 280, 300, card, minsu, [19]],
    ["약국", "약국", 70, 180, cash, younghee, [15]], ["옷", "옷", 590, 1400, card, younghee, [23]],
    ["헤어", "미용실", 250, 600, card, younghee, [18]], ["선물", "친구 결혼 선물", 500, 1000, living, minsu, [28]],
  ];
  const optional = new Set(["옷", "헤어", "선물"]);
  let bill = 0;
  for (let k = -5; k <= 0; k++) {
    const m = month(k).slice(0, 8);
    add(`${m}01`, "income", 3400000, salary, cat("월급", "income"), "민수 월급");
    add(`${m}01`, "transfer", 2500000, salary, null, "생활비 옮기기", minsu, living);
    add(`${m}10`, "income", 900000, living, cat("부수입", "income"), "영희 부수입", younghee);
    if (bill) add(`${m}14`, "transfer", bill, living, null, `${Number(month(k - 1).slice(5, 7))}월 카드값`, minsu, card);
    bill = 13500; // 매달 5일 영상 구독 (반복 내역)
    for (const [sub, memo, a, b, from, by, days] of spend) {
      for (const d of days) {
        const amount = between(a, b) * 100;
        if (optional.has(sub) && rand() < 0.45) continue;
        add(`${m}${pad(d)}`, "expense", amount, from, cat(sub), memo, by);
        if (from === card) bill += amount;
      }
    }
  }

  const rule = (type: string, amount: number, from: Row, category_id: string | null, memo: string, day: number, to: Row | null = null, extra: Row = {}) => ({
    ...base, id: uid(), type, amount, account_id: from.id, to_account_id: to?.id ?? null, category_id, memo, day_of_month: day,
    start_month: month(-5), end_month: null, last_month: null as string | null, active: true, created_by: minsu, ...extra,
  });
  const recurring_rules = [
    rule("expense", 13500, card, cat("어플"), "영상 구독", 5),
    rule("expense", 150000, living, cat("관리비"), "관리비", 10),
    rule("transfer", 300000, living, null, "여행 적금 넣기", 15, travel),
    rule("expense", 286000, living, cat("전세대출금"), "대출 이자", 18),
    rule("transfer", 100000, living, null, "청약 넣기", 20, house),
    rule("expense", 89000, living, cat("통신비"), "통신비", 21),
    rule("expense", 55000, card, cat("운동"), "헬스장", 3, null, { active: false, start_month: month(-3), last_month: month(-1) }),
  ];
  // 지난 반복 내역도 미리 적어 둠 (앱을 열 때 만들어진 것처럼)
  for (const r of recurring_rules.filter((x) => x.active)) {
    for (let k = -5; k <= 0; k++) {
      const date = `${month(k).slice(0, 8)}${pad(r.day_of_month)}`;
      if (date > today) continue;
      transactions.push({ id: uid(), household_id: hid, date, type: r.type, amount: r.amount, account_id: r.account_id, to_account_id: r.to_account_id, category_id: r.category_id, memo: r.memo, created_by: minsu, recurring_id: r.id, created_at: "" });
      r.last_month = month(k);
    }
  }
  transactions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  transactions.forEach((t, i) => { t.created_at = new Date(Date.parse(`${t.date}T00:00:00Z`) + i * 1000).toISOString(); });

  const planCat = (name: string, icon: string, color: string, i: number) => ({ ...base, id: uid(), parent_id: null, name, icon, color, sort_order: i });
  const [insure, common, save, pocket] = [planCat("보험", "🛡️", "#5856D6", 1), planCat("생활비", "🏠", "#FF9500", 2), planCat("저축", "🐷", "#34C759", 3), planCat("용돈", "💸", "#00C7BE", 4)];
  const plan = (name: string, amount: number, c: Row, member_id: string | null, pay_day: number, i: number, extra: Row = {}) => ({
    ...base, id: uid(), member_id, category_id: c.id, name, amount, bank: "예시은행", account_number: `000-0000-${String(1000 + i)}`,
    holder: "홍길동", pay_day, memo: null, start_month: month(-5), end_month: null, sort_order: i, ...extra,
  });
  const plans = [
    plan("민수 실손보험", 48000, insure, minsu, 10, 1), plan("영희 실손보험", 42000, insure, younghee, 10, 2),
    plan("생활비", 1200000, common, null, 1, 3), plan("여행 적금", 300000, save, null, 15, 4, { end_month: month(1) }),
    plan("주택청약", 100000, save, younghee, 20, 5), plan("연금저축", 150000, save, minsu, 25, 6),
    plan("민수 용돈", 300000, pocket, minsu, 1, 7), plan("영희 용돈", 300000, pocket, younghee, 1, 8),
  ];

  return {
    households: [{ id: hid, name: "우리집", invite_code: "abcd1234", created_at: base.created_at }],
    household_members: [
      { household_id: hid, user_id: minsu, nickname: "민수", role: "owner", joined_at: base.created_at, email: "minsu@example.com" },
      { household_id: hid, user_id: younghee, nickname: "영희", role: "member", joined_at: base.created_at, email: "younghee@example.com" },
    ],
    allowed_emails: [{ email: "minsu@example.com" }, { email: "younghee@example.com" }],
    categories, asset_groups, accounts, transactions, recurring_rules, plans,
    plan_categories: [insure, common, save, pocket], budgets: [],
  };
}
