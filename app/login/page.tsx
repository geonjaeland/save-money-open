// 로그인 화면. 방금 설치해서 가계부가 없으면 첫 계정 만들기부터 보여 줍니다.
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/supabase/env";
import LoginForm from "./login-form";

export default async function LoginPage() {
  await connection(); // 빌드할 때가 아니라 열 때마다 확인
  const { data } = isConfigured ? await (await createClient()).rpc("needs_setup") : { data: false };
  return <LoginForm firstRun={data === true} />;
}
