// 백업 파일 만들기 (서버 전용): 내역 CSV · 가계부 전체 JSON · 둘 다면 ZIP 하나로
import { crc32, deflateRawSync } from "node:zlib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildTree, type Category } from "@/lib/categories";
import { fetchAll, type Tx } from "@/lib/data";
import { todayKST } from "@/lib/format";
import { csvName, jsonName, zipName } from "@/lib/backup-names";

export type BackupFormat = "csv" | "json" | "both";
export type BackupRequest = { format: BackupFormat; from: string; to: string; type: string };
export type BackupFile = { name: string; asciiName: string; mime: string; body: Buffer };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TYPE_LABEL: Record<string, string> = { income: "수입", expense: "지출", transfer: "이체" };
const MAX_ROWS = 1_000_000; // 백업이 말없이 잘리지 않도록 넉넉하게

// 요청 값 검사. 문제가 있으면 안내 문구를 돌려줌 (기간·구분은 CSV 에만 쓰임)
export function parseBackup(get: (key: string) => string): BackupRequest | string {
  const format = get("format") || "csv";
  if (format !== "csv" && format !== "json" && format !== "both") return "파일 형식을 골라 주세요.";
  const [from, to, type] = [get("from"), get("to"), get("type")];
  if (format !== "json") {
    if (!DATE.test(from) || !DATE.test(to) || to < from) return "기간을 확인해 주세요.";
    if (type && !Object.hasOwn(TYPE_LABEL, type)) return "구분을 확인해 주세요.";
  }
  return { format, from, to, type };
}

// 엑셀이 수식으로 읽지 않도록 (= + - @ 로 시작하는 글자 앞에 ')
function cell(v: string | number | null | undefined) {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

type Row = Record<string, unknown>;
const table = (supabase: SupabaseClient, hid: string, name: string, columns = "*", orderBy = "id") =>
  fetchAll<Row>((a, b) => supabase.from(name).select(columns).eq("household_id", hid).order(orderBy).range(a, b) as never, 1000, MAX_ROWS);

async function csvFile(supabase: SupabaseClient, hid: string, { from, to, type }: BackupRequest): Promise<BackupFile> {
  const [cats, accounts, members, txs] = await Promise.all([
    table(supabase, hid, "categories"),
    table(supabase, hid, "accounts", "id, name"),
    table(supabase, hid, "household_members", "user_id, nickname", "user_id"),
    fetchAll<Tx>((a, b) => {
      let q = supabase.from("transactions").select("id, date, type, amount, account_id, to_account_id, category_id, memo, created_by")
        .eq("household_id", hid).gte("date", from).lte("date", to);
      if (type) q = q.eq("type", type);
      return q.order("date").order("created_at").order("id").range(a, b) as never;
    }, 1000, MAX_ROWS),
  ]);
  const tree = buildTree(cats as unknown as Category[]);
  const accName = new Map(accounts.map((a) => [a.id as string, a.name as string]));
  const who = new Map(members.map((m) => [m.user_id as string, m.nickname as string]));

  const lines = [["날짜", "구분", "대분류", "소분류", "금액", "결제수단", "받는 계좌", "메모", "작성자"].join(",")];
  for (const t of txs) {
    const c = t.category_id ? tree.byId.get(t.category_id) : undefined;
    lines.push([
      cell(t.date),
      cell(TYPE_LABEL[t.type]),
      cell(t.type === "transfer" ? "" : tree.majorOf(t.category_id)?.name ?? "미분류"),
      cell(c?.parent_id ? c.name : ""),
      t.type === "expense" ? -t.amount : t.amount,
      cell(accName.get(t.account_id)),
      cell(t.to_account_id ? accName.get(t.to_account_id) : ""),
      cell(t.memo),
      cell(who.get(t.created_by)),
    ].join(","));
  }
  return {
    name: csvName(from, to),
    asciiName: `household_${from}_${to}.csv`,
    mime: "text/csv",
    body: Buffer.from("\uFEFF" + lines.join("\r\n") + "\r\n", "utf8"), // BOM: 엑셀에서 한글이 깨지지 않게
  };
}

// 가계부 전체 (초대 코드는 빼고)
async function jsonFile(supabase: SupabaseClient, hid: string): Promise<BackupFile> {
  const { data: household, error } = await supabase.from("households").select("id, name, created_at").eq("id", hid).single();
  if (error) throw new Error(error.message);
  const names = ["accounts", "asset_groups", "categories", "transactions", "recurring_rules", "plans", "plan_categories", "budgets"];
  const [members, ...rows] = await Promise.all([
    table(supabase, hid, "household_members", "user_id, nickname, role, joined_at", "user_id"),
    ...names.map((n) => table(supabase, hid, n)),
  ]);
  const data = {
    app: "save-money", version: 1, exported_at: new Date().toISOString(),
    household, members, ...Object.fromEntries(names.map((n, i) => [n, rows[i]])),
  };
  const day = todayKST();
  return { name: jsonName(day), asciiName: `household_backup_${day}.json`, mime: "application/json", body: Buffer.from(JSON.stringify(data, null, 1), "utf8") };
}

export function buildBackup(supabase: SupabaseClient, hid: string, req: BackupRequest): Promise<BackupFile[]> {
  return Promise.all([
    ...(req.format !== "json" ? [csvFile(supabase, hid, req)] : []),
    ...(req.format !== "csv" ? [jsonFile(supabase, hid)] : []),
  ]);
}

// 파일 여러 개 → ZIP 하나 (휴대폰 브라우저는 파일 두 개를 한꺼번에 못 받는 경우가 많음)
export function zipFiles(files: BackupFile[], { from, to }: BackupRequest): BackupFile {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8");
    const packed = deflateRawSync(f.body);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); // 필요한 버전
    common.writeUInt16LE(0x0800, 2); // 파일 이름은 UTF-8
    common.writeUInt16LE(8, 4); // deflate
    common.writeUInt16LE(0, 6);
    common.writeUInt16LE(0x21, 8); // 날짜 1980-01-01
    common.writeUInt32LE(crc32(f.body), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(f.body.length, 18);
    common.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from("504b0304", "hex"), common, name, packed]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(Buffer.concat([Buffer.from("504b01021400", "hex"), common, tail, name]));
    parts.push(local);
    offset += local.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write("504b0506", 0, "hex");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return { name: zipName(from, to), asciiName: `household_backup_${from}_${to}.zip`, mime: "application/zip", body: Buffer.concat([...parts, dir, end]) };
}

// 로그인한 사람의 가계부 id
export async function backupHousehold(supabase: SupabaseClient) {
  const { data: auth } = await supabase.auth.getClaims();
  const uid = auth?.claims?.sub;
  if (!uid) return { status: 401, error: "로그인이 필요해요." } as const;
  const { data, error } = await supabase.from("household_members").select("household_id").eq("user_id", uid).limit(1).maybeSingle();
  if (error) return { status: 500, error: error.message } as const;
  if (!data) return { status: 403, error: "가계부가 없어요." } as const;
  return { uid, hid: data.household_id as string } as const;
}
