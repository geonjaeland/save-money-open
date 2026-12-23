// 구글 로그인 후 돌아오는 곳: Supabase 가 준 code 를 로그인 세션(쿠키)으로 바꾼 뒤 홈으로 보냅니다.
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/`);
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`);
  }

  // 가입 제한(enforce_allowed_email)에 걸리면 Supabase 가 error_description 을 붙여 돌려보냅니다
  const reason = searchParams.get("error_description") ?? searchParams.get("error") ?? "로그인에 실패했어요.";
  return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);
}
