// 배포할 때 데이터베이스 표를 자동으로 만듭니다 (supabase/migrations/*.sql 을 번호 순서대로 한 번씩).
//   Vercel 에 Supabase 를 연결하면 들어오는 POSTGRES_URL_NON_POOLING 을 씁니다.
//   이 값이 없으면 건너뜁니다 → README 의 "직접 설치" 대로 SQL Editor 에서 실행하세요.
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const raw = process.env.POSTGRES_URL_NON_POOLING;
if (!raw) {
  console.log("[migrate] POSTGRES_URL_NON_POOLING 이 없어 건너뜁니다.");
  process.exit(0);
}
if (process.env.VERCEL_ENV === "preview") {
  console.log("[migrate] 미리보기 배포에서는 DB 를 바꾸지 않습니다.");
  process.exit(0);
}

// sslmode=require 와 같은 동작: 암호화는 하되 Supabase 자체 인증서라 발급 기관은 확인하지 않음
const url = new URL(raw);
const noSsl = url.searchParams.get("sslmode") === "disable";
url.searchParams.delete("sslmode");
const client = new pg.Client({ connectionString: url.toString(), ssl: noSsl ? false : { rejectUnauthorized: false } });

const dir = new URL("../supabase/migrations/", import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

await client.connect();
try {
  // 배포 두 개가 겹쳐도 한 번만 실행되도록 잠금 + 전부 성공하거나 전부 취소
  await client.query("begin");
  await client.query("select pg_advisory_xact_lock(hashtext('save_money_migrate'))");
  const { rows: [{ ready }] } = await client.query("select to_regclass('public.app_migrations') is not null as ready");
  const done = new Set(ready ? (await client.query("select name from public.app_migrations")).rows.map((r) => r.name) : []);
  for (const file of files) {
    const name = file.replace(/\.sql$/, "");
    if (done.has(name)) continue;
    console.log(`[migrate] ${name} 실행`);
    await client.query(await readFile(new URL(file, dir), "utf8"));
  }
  await client.query("notify pgrst, 'reload schema'");
  await client.query("commit");
  console.log("[migrate] 완료");
} catch (e) {
  await client.query("rollback").catch(() => {});
  console.error("[migrate] 실패:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
