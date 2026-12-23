// 모든 요청 전에 로그인 세션을 갱신하고, 로그인 안 했으면 /login 으로 보냅니다.
// (개발 중에는 .env.local 의 DEV_AUTO_LOGIN_* 계정으로 자동 로그인 — npm run dev 에서만)
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isConfigured, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

export async function proxy(request: NextRequest) {
  // Supabase 가 연결되기 전이면 어디로 들어와도 연결 안내 화면을 보여 줌
  if (!isConfigured) {
    const url = request.nextUrl.clone();
    url.pathname = "/setup";
    return NextResponse.rewrite(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getClaims(): JWT 서명을 공개키로 검사 (Supabase 까지 왕복하지 않아 빠름). 만료된 세션은 여기서 갱신됩니다.
  const { data: auth } = await supabase.auth.getClaims();
  let user: { id: string } | null = auth?.claims?.sub ? { id: auth.claims.sub } : null;

  const path = request.nextUrl.pathname;
  const onLogin = path.startsWith("/login");
  const onAuthCallback = path.startsWith("/auth/"); // 구글 로그인 후 돌아오는 곳 (아직 로그인 전이어도 열려 있어야 함)

  // 개발용 자동 로그인: `npm run dev` 일 때만 동작 (Vercel 배포본은 NODE_ENV=production 이라 절대 동작 안 함)
  if (!user && DEV_AUTO_LOGIN && !onAuthCallback) {
    const { data, error } = await supabase.auth.signInWithPassword(DEV_AUTO_LOGIN);
    if (error) console.warn(`[개발용 자동 로그인 실패] ${DEV_AUTO_LOGIN.email}: ${error.message}`);
    user = data.user;
  }

  if (!user && !onLogin && !onAuthCallback) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // 이미 로그인됐는데 /login 에 오면 홈으로 (세션 쿠키도 함께 넘김)
  if (user && onLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}

const DEV_AUTO_LOGIN =
  process.env.NODE_ENV === "development" && process.env.DEV_AUTO_LOGIN_EMAIL && process.env.DEV_AUTO_LOGIN_PASSWORD
    ? { email: process.env.DEV_AUTO_LOGIN_EMAIL, password: process.env.DEV_AUTO_LOGIN_PASSWORD }
    : null;

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
