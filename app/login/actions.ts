"use server";

// 회원가입: 확인 메일 없이 바로 계정을 만듭니다 (설치한 사람이 Supabase 메일 설정을 만지지 않아도 되도록).
//   비밀 키는 Vercel 의 Supabase 연결이 넣어 주며 서버에서만 씁니다. 절대 브라우저로 보내지 않습니다.
//   누가 가입할 수 있는지는 DB 의 enforce_allowed_email 이 검사합니다.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/supabase/env";

type Result = { status: "created" } | { status: "no-key" } | { status: "error"; message: string };

export async function signUpDirect(email: string, password: string): Promise<Result> {
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return { status: "no-key" }; // 직접 설치한 경우: 브라우저에서 일반 가입으로 진행
  if (typeof email !== "string" || typeof password !== "string" || password.length < 6)
    return { status: "error", message: "비밀번호는 6자 이상이어야 해요." };

  const admin = createClient(SUPABASE_URL, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await admin.auth.admin.createUser({ email: email.trim(), password, email_confirm: true });
  if (error?.status === 401 || error?.status === 403) {
    console.error("[signUpDirect] 비밀 키가 거부됨:", error.message);
    return { status: "no-key" }; // 키가 바뀌었거나 만료됨 → 일반 가입으로
  }
  return error ? { status: "error", message: error.message } : { status: "created" };
}
