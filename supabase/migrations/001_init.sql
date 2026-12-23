-- =====================================================================
-- Save money 데이터베이스 (Supabase / PostgreSQL)
--   Vercel 배포 버튼으로 설치하면 자동으로 실행됩니다 (scripts/migrate.mjs).
--   직접 설치한다면 새 Supabase 프로젝트의 SQL Editor 에 migrations 파일을 번호 순서대로 한 번씩 Run 하세요.
-- =====================================================================

-- 실행한 파일 기록 (정책 없는 RLS → 앱에서는 볼 수 없음)
create table app_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
alter table app_migrations enable row level security;

-- ---------------------------------------------------------------------
-- 테이블
-- ---------------------------------------------------------------------

-- 가구(가족 단위). 모든 데이터는 household_id 로 묶입니다.
create table households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at  timestamptz not null default now()
);

-- 가구 구성원 (로그인한 사용자 ↔ 가구)
create table household_members (
  household_id uuid not null references households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  nickname     text not null,                                   -- 예: 엄마, 아빠, 민수
  role         text not null default 'member' check (role in ('owner', 'member')),
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- 자산/결제수단
create table accounts (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references households(id) on delete cascade,
  name            text not null,                                -- 예: 현금, 국민은행, 아빠 신한카드
  type            text not null check (type in ('cash', 'bank', 'card', 'savings', 'investment', 'loan')),
  owner_id        uuid references auth.users(id) on delete set null, -- null 이면 공용
  initial_balance bigint not null default 0,
  created_at      timestamptz not null default now()
);

-- 카테고리
create table categories (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name         text not null,
  type         text not null check (type in ('income', 'expense')),
  parent_id    uuid references categories(id) on delete set null,
  color        text not null default '#94a3b8',
  sort_order   int  not null default 0
);

-- 거래 내역 (핵심)
create table transactions (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references households(id) on delete cascade,
  date          date not null,
  type          text not null check (type in ('income', 'expense', 'transfer')),
  amount        bigint not null check (amount > 0),             -- 원 단위 정수
  account_id    uuid not null references accounts(id) on delete restrict,
  to_account_id uuid references accounts(id) on delete restrict,-- 이체일 때만
  category_id   uuid references categories(id) on delete set null,
  memo          text,
  created_by    uuid not null default auth.uid() references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- 이체는 받는 계좌가 있어야 하고, 수입/지출은 받는 계좌가 없어야 함
  constraint transfer_shape check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id)
    or (type <> 'transfer' and to_account_id is null)
  )
);
create index transactions_household_date_idx on transactions (household_id, date desc);

-- 월 예산 (month 는 그 달 1일로 저장: 2026-12-01)
create table budgets (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  month        date not null check (extract(day from month) = 1),
  category_id  uuid references categories(id) on delete cascade, -- null 이면 전체 예산
  amount       bigint not null check (amount >= 0),
  unique (household_id, month, category_id)
);

-- updated_at 자동 갱신
create function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger transactions_touch before update on transactions
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------
-- 권한 (Row Level Security) : 같은 가구 구성원만 데이터에 접근
-- ---------------------------------------------------------------------

-- security definer 로 만들어 household_members 정책의 재귀 문제를 피함
create function is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members
    where household_id = hid and user_id = auth.uid()
  );
$$;

alter table households        enable row level security;
alter table household_members enable row level security;
alter table accounts          enable row level security;
alter table categories        enable row level security;
alter table transactions      enable row level security;
alter table budgets           enable row level security;

-- 가구: 구성원만 조회, 소유자만 이름 변경 (생성은 아래 RPC 로만)
create policy "members read household" on households
  for select using (is_member(id));
create policy "owner updates household" on households
  for update using (
    exists (select 1 from household_members
            where household_id = id and user_id = auth.uid() and role = 'owner')
  );

-- 구성원: 같은 가구끼리 조회, 본인 닉네임 수정, 본인 탈퇴 (가입은 RPC 로만)
create policy "members read members" on household_members
  for select using (is_member(household_id));
create policy "member updates self" on household_members
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "member leaves" on household_members
  for delete using (user_id = auth.uid());

-- 나머지 테이블: 같은 가구 구성원이면 읽기/쓰기 모두 가능
create policy "members manage accounts" on accounts
  for all using (is_member(household_id)) with check (is_member(household_id));
create policy "members manage categories" on categories
  for all using (is_member(household_id)) with check (is_member(household_id));
create policy "members manage transactions" on transactions
  for all using (is_member(household_id)) with check (is_member(household_id));
create policy "members manage budgets" on budgets
  for all using (is_member(household_id)) with check (is_member(household_id));

-- ---------------------------------------------------------------------
-- 카테고리 아이콘 (대분류-소분류는 기존 categories.parent_id 사용)
-- ---------------------------------------------------------------------
alter table categories add column if not exists icon text not null default '';

-- ---------------------------------------------------------------------
-- 자산 분류: 대분류(kind 고정: 현금/은행/카드/저축/투자/대출) → 소분류
-- ---------------------------------------------------------------------
create table if not exists asset_groups (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  parent_id    uuid references asset_groups(id) on delete cascade,   -- null 이면 대분류
  name         text not null check (char_length(name) between 1 and 20),
  kind         text not null check (kind in ('cash', 'bank', 'card', 'savings', 'investment', 'loan')),
  sort_order   int  not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists asset_groups_household_idx on asset_groups (household_id);

alter table accounts add column if not exists group_id uuid references asset_groups(id) on delete set null;
alter table accounts drop constraint if exists accounts_type_check;
alter table accounts add constraint accounts_type_check
  check (type in ('cash', 'bank', 'card', 'savings', 'investment', 'loan'));

-- ---------------------------------------------------------------------
-- 월 반복 내역 (월세, 구독료, 적금 자동이체 …)
-- ---------------------------------------------------------------------
create table if not exists recurring_rules (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references households(id) on delete cascade,
  type          text not null check (type in ('income', 'expense', 'transfer')),
  amount        bigint not null check (amount > 0),
  account_id    uuid not null references accounts(id) on delete cascade,
  to_account_id uuid references accounts(id) on delete cascade,
  category_id   uuid references categories(id) on delete set null,
  memo          text,
  day_of_month  int  not null check (day_of_month between 1 and 31),   -- 31 이면 그 달 마지막 날
  start_month   date not null check (extract(day from start_month) = 1),
  end_month     date check (end_month is null or extract(day from end_month) = 1),
  last_month    date,                                                  -- 마지막으로 내역을 만든 달
  active        boolean not null default true,
  created_by    uuid not null default auth.uid() references auth.users(id),
  created_at    timestamptz not null default now(),
  constraint recurring_shape check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id)
    or (type <> 'transfer' and to_account_id is null)
  )
);
create index if not exists recurring_rules_household_idx on recurring_rules (household_id);

alter table transactions add column if not exists recurring_id uuid references recurring_rules(id) on delete set null;
create unique index if not exists transactions_recurring_once on transactions (recurring_id, date) where recurring_id is not null;

-- 날짜가 된 반복 내역을 실제 내역으로 만들기 (화면을 열 때 호출. 이미 만든 달은 건너뜀)
create or replace function apply_recurring(hid uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  r     record;
  m     date;
  d     date;
  today date := (now() at time zone 'Asia/Seoul')::date;
  cur   date := date_trunc('month', (now() at time zone 'Asia/Seoul'))::date;
  n     int := 0;
  k     int;
begin
  if not is_member(hid) then raise exception '가계부 구성원이 아니에요'; end if;

  for r in select * from recurring_rules where household_id = hid and active for update skip locked loop
    m := greatest(coalesce((r.last_month + interval '1 month')::date, r.start_month), r.start_month);
    while m <= cur and (r.end_month is null or m <= r.end_month) loop
      d := least(m + (r.day_of_month - 1), (m + interval '1 month' - interval '1 day')::date);
      exit when d > today;
      insert into transactions (household_id, date, type, amount, account_id, to_account_id, category_id, memo, created_by, recurring_id)
      values (hid, d, r.type, r.amount, r.account_id, r.to_account_id,
              case when r.type = 'transfer' then null else r.category_id end, r.memo, r.created_by, r.id)
      on conflict (recurring_id, date) where recurring_id is not null do nothing;
      get diagnostics k = row_count;
      n := n + k;
      update recurring_rules set last_month = m where id = r.id;
      m := (m + interval '1 month')::date;
    end loop;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- 새 가계부의 기본 분류 (지출 대-소분류 · 자산 대-소분류)
-- ---------------------------------------------------------------------
create or replace function seed_household_defaults(hid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  e   jsonb;
  pid uuid;
  sub text;
  i   int := 0;
  j   int;
begin
  -- 지출: [이름, 아이콘, 색, [소분류…]]
  for e in select * from jsonb_array_elements('[
    ["주거/통신","🏠","#8E8E93",["관리비","공과금","통신비","월세","전세대출금"]],
    ["보험","🛡️","#5856D6",[]],
    ["교통/차량","🚗","#007AFF",["대중교통","택시","주유","정비","렌트","주차"]],
    ["식비","🍚","#FF9500",["식료품","간식","외식","배달"]],
    ["생활용품","🧺","#5AC8FA",["가구","가전","주방","욕실","잡화"]],
    ["취미/여가","🎬","#FF2D55",["영화공연","음악도서","어플","여행","운동"]],
    ["패션/미용","👗","#AF52DE",["옷","화장품","헤어","세탁"]],
    ["반려동물","🐾","#FFCC00",["사료/간식","병원","용품"]],
    ["부모님","👵","#A2845E",[]],
    ["경조사비","🎁","#34C759",["경조사비","회비","선물"]],
    ["건강","💊","#FF3B30",["병원","약국","영양제"]],
    ["교육","📚","#30B0C7",["학비","학원비","교재비","육아"]],
    ["용돈","💸","#00C7BE",[]]
  ]'::jsonb) loop
    i := i + 1;
    insert into categories (household_id, name, type, icon, color, sort_order)
      values (hid, e->>0, 'expense', e->>1, e->>2, i) returning id into pid;
    j := 0;
    for sub in select jsonb_array_elements_text(e->3) loop
      j := j + 1;
      insert into categories (household_id, name, type, icon, color, sort_order, parent_id)
        values (hid, sub, 'expense', '', e->>2, j, pid);
    end loop;
  end loop;

  -- 수입
  insert into categories (household_id, name, type, icon, color, sort_order) values
    (hid, '월급',     'income', '💰', '#34C759', 1),
    (hid, '상여',     'income', '🏅', '#30D158', 2),
    (hid, '부수입',   'income', '💵', '#00C7BE', 3),
    (hid, '금융소득', 'income', '🏦', '#007AFF', 4),
    (hid, '용돈',     'income', '🤑', '#FFCC00', 5),
    (hid, '기타 수입','income', '📥', '#8E8E93', 6);

  -- 자산: [이름, kind, [소분류…]]
  i := 0;
  for e in select * from jsonb_array_elements('[
    ["현금","cash",[]],
    ["은행","bank",["계좌","체크카드"]],
    ["카드","card",["신용카드"]],
    ["저축","savings",["적금","예금","청약"]],
    ["투자","investment",["주식","ISA","연금"]],
    ["대출","loan",["전세대출","신용대출"]]
  ]'::jsonb) loop
    i := i + 1;
    insert into asset_groups (household_id, name, kind, sort_order)
      values (hid, e->>0, e->>1, i) returning id into pid;
    j := 0;
    for sub in select jsonb_array_elements_text(e->2) loop
      j := j + 1;
      insert into asset_groups (household_id, name, kind, sort_order, parent_id) values (hid, sub, e->>1, j, pid);
    end loop;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 계좌 메모 · 만기일 · 숨김 · 잔액
-- ---------------------------------------------------------------------
alter table accounts add column if not exists archived_at timestamptz;
create index if not exists transactions_account_idx on transactions (account_id);
create index if not exists transactions_to_account_idx on transactions (to_account_id);
alter table accounts add column if not exists note text;
alter table accounts drop constraint if exists accounts_note_length;
alter table accounts add constraint accounts_note_length check (note is null or char_length(note) <= 200);

alter table accounts add column if not exists maturity_date date;

-- 계좌별 현재 잔액 = 시작 잔액 + 수입 - 지출 - 보낸 이체 + 받은 이체
-- security_invoker: 조회하는 사람의 권한(RLS)이 그대로 적용됨
create or replace view account_balances with (security_invoker = true) as
select
  a.id, a.household_id, a.name, a.type, a.owner_id, a.initial_balance, a.archived_at, a.created_at,
  (
    a.initial_balance
    + coalesce((select sum(case when t.type = 'income' then t.amount else -t.amount end)
                from transactions t where t.account_id = a.id), 0)
    + coalesce((select sum(t.amount) from transactions t
                where t.to_account_id = a.id and t.type = 'transfer'), 0)
  )::bigint as balance,
  a.group_id,
  a.note,
  a.maturity_date
from accounts a;

grant select on account_balances to authenticated;

-- ---------------------------------------------------------------------
-- 계획 (매달 내야 하는 돈)
-- ---------------------------------------------------------------------
create table if not exists plans (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references households(id) on delete cascade,
  member_id      uuid references auth.users(id) on delete set null,      -- null 이면 공동
  name           text not null check (char_length(name) between 1 and 30),
  amount         bigint not null check (amount >= 0),
  bank           text check (bank is null or char_length(bank) <= 30),
  account_number text check (account_number is null or char_length(account_number) <= 40),
  holder         text check (holder is null or char_length(holder) <= 30),
  pay_day        int  check (pay_day is null or pay_day between 1 and 31),
  memo           text check (memo is null or char_length(memo) <= 200),
  start_month    date not null check (extract(day from start_month) = 1),
  end_month      date check (end_month is null or (extract(day from end_month) = 1 and end_month >= start_month)),
  sort_order     int  not null default 0,
  created_at     timestamptz not null default now()
);
create index if not exists plans_household_idx on plans (household_id);

alter table plans enable row level security;
drop policy if exists "members manage plans" on plans;
create policy "members manage plans" on plans
  for all using (is_member(household_id)) with check (is_member(household_id));
grant select, insert, update, delete on plans to authenticated;
create table if not exists plan_categories (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  parent_id    uuid references plan_categories(id) on delete cascade,   -- null 이면 대분류
  name         text not null check (char_length(name) between 1 and 20),
  icon         text not null default '',
  color        text not null default '#8E8E93',
  sort_order   int  not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists plan_categories_household_idx on plan_categories (household_id);

alter table plan_categories enable row level security;
drop policy if exists "members manage plan categories" on plan_categories;
create policy "members manage plan categories" on plan_categories
  for all using (is_member(household_id)) with check (is_member(household_id));
grant select, insert, update, delete on plan_categories to authenticated;

alter table plans add column if not exists category_id uuid references plan_categories(id) on delete set null;


-- ---------------------------------------------------------------------
-- 앱에 표 사용 권한 부여 (실제로 볼 수 있는 행은 RLS 가 제한)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter table asset_groups    enable row level security;
alter table recurring_rules enable row level security;

drop policy if exists "members manage asset groups" on asset_groups;
create policy "members manage asset groups" on asset_groups
  for all using (is_member(household_id)) with check (is_member(household_id));
drop policy if exists "members manage recurring" on recurring_rules;
create policy "members manage recurring" on recurring_rules
  for all using (is_member(household_id)) with check (is_member(household_id));

grant select, insert, update, delete on asset_groups, recurring_rules to authenticated;
revoke execute on function seed_household_defaults(uuid) from public, anon, authenticated;
grant execute on function apply_recurring(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 설치한 사람과 허용된 이메일만 들어오게 하기
-- ---------------------------------------------------------------------
-- 가입을 허용할 이메일. 정책 없는 RLS → 아래 함수로만 다룹니다.
create table allowed_emails (
  email      text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table allowed_emails enable row level security;

revoke all on allowed_emails, app_migrations from anon, authenticated;

-- 가계부가 아직 없으면(= 설치 직후) 가입 가능, 가계부가 생긴 뒤에는 허용된 이메일만 가입 가능
create function enforce_allowed_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.households)
     and not exists (select 1 from public.allowed_emails where email = lower(new.email)) then
    raise exception 'signup_not_allowed: 허용된 이메일만 가입할 수 있습니다';
  end if;
  return new;
end $$;

create trigger enforce_allowed_email
  before insert on auth.users
  for each row execute function enforce_allowed_email();
create trigger enforce_allowed_email_update
  before update of email on auth.users
  for each row when (new.email is distinct from old.email)
  execute function enforce_allowed_email();

-- 가구 만들기: 설치본 하나에 가계부 하나. 처음 만든 사람이 소유자가 되고, 그 순간 외부 가입이 닫힙니다.
create function create_household(p_name text, p_nickname text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  hid uuid;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;

  perform pg_advisory_xact_lock(hashtext('create_household'));
  if exists (select 1 from households) then
    raise exception '이미 가계부가 있어요. 만든 사람에게 초대 코드를 받아 참여해 주세요';
  end if;

  insert into allowed_emails (email)
    select lower(email) from auth.users where id = auth.uid() and email is not null
    on conflict do nothing;

  insert into households (name) values (p_name) returning id into hid;
  insert into household_members (household_id, user_id, nickname, role)
    values (hid, auth.uid(), p_nickname, 'owner');

  perform seed_household_defaults(hid);

  insert into accounts (household_id, name, type, group_id)
    select hid, '현금', 'cash', id from asset_groups where household_id = hid and kind = 'cash' and parent_id is null;
  insert into accounts (household_id, name, type, group_id)
    select hid, '생활비 통장', 'bank', id from asset_groups where household_id = hid and name = '계좌' and parent_id is not null;

  return hid;
end $$;

-- 참여하기: 초대 코드 + 허용된 이메일이 모두 맞아야 함
create function join_household(p_code text, p_nickname text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  hid uuid;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if not exists (
    select 1 from auth.users u join allowed_emails a on a.email = lower(u.email) where u.id = auth.uid()
  ) then
    raise exception '허용된 이메일이 아니에요. 가계부를 만든 사람에게 이메일 등록을 부탁해 주세요';
  end if;

  select id into hid from households where invite_code = lower(trim(p_code));
  if hid is null then raise exception '초대 코드가 올바르지 않습니다'; end if;

  insert into household_members (household_id, user_id, nickname)
    values (hid, auth.uid(), p_nickname)
    on conflict (household_id, user_id) do nothing;
  return hid;
end $$;

-- 가족 이메일 관리 (만든 사람만)
create function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where user_id = auth.uid() and role = 'owner');
$$;

create function list_allowed_emails() returns setof text
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_owner() then raise exception '가계부를 만든 사람만 할 수 있어요'; end if;
  return query select email from allowed_emails order by created_at, email;
end $$;

create function add_allowed_email(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception '가계부를 만든 사람만 할 수 있어요'; end if;
  if p_email is null or trim(p_email) !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception '이메일 주소를 확인해 주세요';
  end if;
  insert into allowed_emails (email) values (lower(trim(p_email))) on conflict do nothing;
end $$;

-- 허용 해제: 이미 참여한 사람이면 구성원에서도 빠짐 (그 사람이 적은 내역은 남음)
create function remove_allowed_email(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare
  target text := lower(trim(p_email));
begin
  if not is_owner() then raise exception '가계부를 만든 사람만 할 수 있어요'; end if;
  if exists (select 1 from auth.users where id = auth.uid() and lower(email) = target) then
    raise exception '내 이메일은 지울 수 없어요';
  end if;
  delete from allowed_emails where email = target;
  delete from household_members m using auth.users u where u.id = m.user_id and lower(u.email) = target;
end $$;

-- 구성원은 이름만 바꿀 수 있음 (역할이나 소속을 직접 바꾸지 못하게)
revoke update on household_members, households from anon, authenticated;
grant update (nickname) on household_members to authenticated;
grant update (name) on households to authenticated;

-- 로그인하지 않은 사람은 아무 함수도 부를 수 없음
revoke execute on function create_household(text, text), join_household(text, text), is_owner(),
  list_allowed_emails(), add_allowed_email(text), remove_allowed_email(text), apply_recurring(uuid) from public, anon;
grant execute on function create_household(text, text), join_household(text, text), is_owner(),
  list_allowed_emails(), add_allowed_email(text), remove_allowed_email(text), apply_recurring(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 실시간 반영: 가족이 입력하면 내 화면에도 바로 뜨게
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table transactions;

insert into app_migrations (name) values ('001_init');
