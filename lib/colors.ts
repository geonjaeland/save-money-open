// 파스텔 톤: 분류·자산 색을 흰색과 섞어 부드럽게 (투명도 느낌)
//   soft:   막대·점 (색 60% + 흰색)
//   tintBg: 아이콘 바탕 (색 18% + 흰색)
export const soft = (color: string | undefined, pct = 60) => `color-mix(in srgb, ${color ?? "#8E8E93"} ${pct}%, white)`;
export const tintBg = (color: string | undefined) => `color-mix(in srgb, ${color ?? "#8E8E93"} 18%, white)`;

// 원형 도표용 투명 파스텔 팔레트 (큰 순서대로 사용)
export const PASTEL = [
  "rgba(140, 180, 250, 0.72)", // 하늘
  "rgba(247, 168, 190, 0.70)", // 벚꽃
  "rgba(150, 214, 190, 0.72)", // 민트
  "rgba(196, 178, 244, 0.72)", // 라벤더
  "rgba(255, 199, 150, 0.72)", // 살구
  "rgba(250, 220, 130, 0.70)", // 레몬
  "rgba(150, 206, 232, 0.72)", // 물빛
  "rgba(232, 182, 226, 0.70)", // 연보라
  "rgba(190, 214, 160, 0.72)", // 연두
  "rgba(214, 196, 178, 0.72)", // 베이지
];
export const pastelAt = (i: number) => PASTEL[i % PASTEL.length];

// 값 목록 → 조각 사이에 얇은 흰 틈이 있는 conic-gradient
export function donutGradient(values: number[]) {
  const total = values.reduce((s, v) => s + v, 0);
  if (!total) return "rgba(120, 132, 170, 0.08)";
  const gap = values.filter((v) => v > 0).length > 1 ? 0.6 : 0; // 틈 (%)
  let acc = 0;
  const stops: string[] = [];
  values.forEach((v, i) => {
    if (v <= 0) return;
    const from = (acc / total) * 100;
    acc += v;
    const to = (acc / total) * 100;
    const end = Math.max(from, to - gap);
    stops.push(`${pastelAt(i)} ${from}% ${end}%`, `transparent ${end}% ${to}%`);
  });
  return `conic-gradient(from -90deg, ${stops.join(", ")})`;
}

// 도넛 조각 가운데(링 위)에 붙일 퍼센트 라벨 위치. 너무 작은 조각(4% 미만)은 생략
export function donutLabels(values: number[], radiusPct = 42) {
  const total = values.reduce((s, v) => s + Math.max(0, v), 0);
  if (!total) return [];
  let acc = 0;
  const out: { pct: number; left: string; top: string }[] = [];
  for (const v of values) {
    if (v <= 0) continue;
    const mid = (acc + v / 2) / total;
    acc += v;
    const pct = Math.round((v / total) * 100);
    if (pct < 4) continue;
    const rad = ((-90 + mid * 360) * Math.PI) / 180; // conic-gradient 는 위쪽 기준 시계방향
    out.push({ pct, left: `${50 + radiusPct * Math.sin(rad)}%`, top: `${50 - radiusPct * Math.cos(rad)}%` });
  }
  return out;
}
