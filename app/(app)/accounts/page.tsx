import { redirect } from "next/navigation";

// 예전 주소 → 자산 화면
export default function AccountsRedirect() {
  redirect("/assets");
}
