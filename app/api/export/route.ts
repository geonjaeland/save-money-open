// 백업 파일 다운로드: CSV(기간별 내역) · JSON(가계부 전체) · 둘 다(ZIP) — 로그인한 가족만 (RLS 로도 막혀 있음)
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { backupHousehold, buildBackup, parseBackup, zipFiles } from "@/lib/backup";

export async function GET(request: NextRequest) {
  const req = parseBackup((k) => request.nextUrl.searchParams.get(k) ?? "");
  if (typeof req === "string") return new NextResponse(req, { status: 400 });

  const supabase = await createClient();
  const who = await backupHousehold(supabase);
  if ("error" in who) return new NextResponse(who.error, { status: who.status });

  try {
    const files = await buildBackup(supabase, who.hid, req);
    const file = files.length > 1 ? zipFiles(files, req) : files[0];
    return new NextResponse(new Uint8Array(file.body), {
      headers: {
        "Content-Type": file.mime === "text/csv" ? "text/csv; charset=utf-8" : file.mime,
        "Content-Disposition": `attachment; filename="${file.asciiName}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return new NextResponse(`내보내기 실패: ${(e as Error).message}`, { status: 500 });
  }
}
