// Supabase 접속 정보 (브라우저에 공개되는 값만). 사용자가 자기 Vercel 에 넣은 환경변수에서 옵니다.
//   Vercel 의 Supabase 연결이 넣어 주는 이름과, 직접 넣을 때 쓰는 이름을 모두 받습니다.
//   (NEXT_PUBLIC_ 값은 빌드할 때 글자 그대로 치환되므로 이름을 풀어서 적어야 합니다)
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);
