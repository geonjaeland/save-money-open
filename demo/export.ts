// 백업: 앱의 파일 만들기 코드를 브라우저에서 그대로 실행
import { backupHousehold, buildBackup, parseBackup, zipFiles } from "@/lib/backup";
import { createClient } from "./shims/supabase";

async function make(url: string) {
  const params = new URL(url, "http://demo").searchParams;
  const req = parseBackup((k) => params.get(k) ?? "");
  if (typeof req === "string") throw new Error(req);
  const supabase = createClient() as never;
  const who = await backupHousehold(supabase);
  if ("error" in who) throw new Error(who.error);
  const files = await buildBackup(supabase, who.hid, req);
  return files.length > 1 ? zipFiles(files, req) : files[0];
}

export async function apiFetch(url: string, _?: unknown) {
  try {
    const f = await make(url);
    return new Response(new Uint8Array(f.body), { headers: { "Content-Type": f.mime } });
  } catch (e) {
    return new Response((e as Error).message, { status: 400 });
  }
}

export async function download(url: string) {
  const f = await make(url);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([new Uint8Array(f.body)], { type: f.mime }));
  a.download = f.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
