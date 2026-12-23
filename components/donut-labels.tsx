// 원형도표 조각 위에 N% 표시
import { donutLabels } from "@/lib/colors";

export default function DonutLabels({ values }: { values: number[] }) {
  return (
    <>
      {donutLabels(values).map((l, i) => (
        <span key={i} className="donut-pct" style={{ left: l.left, top: l.top }}>{l.pct}%</span>
      ))}
    </>
  );
}
