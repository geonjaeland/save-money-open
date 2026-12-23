// 기간별 사용 내역 다운로드 (엑셀에서 열리는 CSV)
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { todayKST, monthRange } from "@/lib/format";
import PageHeader from "@/components/page-header";
import ExportForm from "./export-form";

export default async function ExportPage() {
  await requireHousehold();
  const today = todayKST();
  const month = today.slice(0, 7);
  const { prev } = monthRange(month);
  const lastDay = (ym: string) => {
    const [y, m] = ym.split("-").map(Number);
    return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  };
  const presets = [
    { label: "이번 달", from: `${month}-01`, to: today },
    { label: "지난 달", from: `${prev}-01`, to: lastDay(prev) },
    { label: "최근 3개월", from: `${monthRange(monthRange(prev).prev).start}`, to: today },
    { label: "올해", from: `${today.slice(0, 4)}-01-01`, to: today },
    { label: "작년", from: `${Number(today.slice(0, 4)) - 1}-01-01`, to: `${Number(today.slice(0, 4)) - 1}-12-31` },
    { label: "전체", from: "2000-01-01", to: today },
  ];

  return (
    <div className="narrow">
      <PageHeader title="내보내기" sub="기간별 사용 내역 다운로드" refresh={false} />
      <ExportForm presets={presets} />
      <p className="section-foot">
        엑셀·구글 시트에서 바로 열 수 있는 CSV 파일로 받아요. 열: 날짜, 구분, 대분류, 소분류, 금액, 결제수단, 받는 계좌, 메모, 작성자.
        자산 현황은 <Link href="/assets">자산</Link> 화면에서 볼 수 있어요.
      </p>
    </div>
  );
}
