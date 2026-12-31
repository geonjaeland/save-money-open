// 카드 앱 이용내역에서 복사한 글자를 내역으로 나누기 (신한카드 '카드이용내역' 화면 기준)
//   가게 이름 · 날짜 · 금액이 한 건씩 섞여 있어도, 금액만 뒤에 몰려 있어도 읽습니다.

export type PastedRow = { date: string; memo: string; amount: number; cancelled: boolean };
export type Pasted = { rows: PastedRow[]; checkAmounts: boolean }; // checkAmounts: 금액 개수가 안 맞아 순서대로 넣음

const DATE = /(?:(20\d{2}|\d{2})\s*[.\-/년]\s*)?(\d{1,2})\s*[.\-/월]\s*(\d{1,2})(?:일|\.)?(?=\s|$|\()/;
const AMOUNT = /(-?\s?(?:\d{1,3}(?:[,.]\d{3})+|\d+))\s*[원윈]/;
const BARE_AMOUNT = /^-?\d{1,3}(?:,\d{3})+$/;
const META = /본인|가족|\d{3,4}\s*[*＊]+|일시불|할부|\d+\s*개월|신용|체크|자동납부|\S*페이(?=\s|$)|승인|매입|취소|\d{1,2}:\d{2}(:\d{2})?|[·•∙ㆍ・*|]/g;
const WORD = /[가-힣A-Za-z]/;

function readDate(line: string, today: string): string {
  const m = line.match(DATE);
  if (!m) return "";
  const [mm, dd] = [Number(m[2]), Number(m[3])];
  const thisYear = Number(today.slice(0, 4));
  const make = (y: number) => `${y}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  let date = make(m[1] ? Number(m[1].length === 2 ? `20${m[1]}` : m[1]) : thisYear);
  if (!m[1] && date > today) date = make(thisYear - 1); // 연도가 없으면 지난 날짜로
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date ? date : "";
}

// "주식회사 행복김밥" "(주)행복김밥" → "행복김밥"
const cleanName = (s: string) => s.replace(/\(\s*[주유]\s*\)|㈜|주식회사|유한회사/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);

export function parseCardText(text: string, today: string): Pasted {
  type Item = { kind: "date"; date: string; rest: string; cancelled: boolean } | { kind: "amount"; value: number } | { kind: "name"; name: string } | { kind: "cancel" };
  const items: Item[] = [];
  for (const raw of text.normalize("NFC").split(/\r?\n/)) {
    let line = raw.replace(/\t/g, " ").trim();
    if (!line) continue;
    const am = line.match(AMOUNT) ?? (BARE_AMOUNT.test(line) ? [line, line] : null);
    if (am) line = line.replace(am[0], " ").trim();
    const date = readDate(line, today);
    if (date) {
      items.push({ kind: "date", date, rest: line.replace(DATE, " ").replace(META, " ").trim(), cancelled: /취소/.test(line) });
    } else if (WORD.test(line)) {
      const isMeta = /^[·•∙ㆍ・]/.test(line) || !WORD.test(line.replace(META, " "));
      // '쿠팡페이' 처럼 결제 이름과 비슷한 가게도 있어서, 점(·)이 없으면 이름 후보로 남겨 둠
      if (!isMeta || /^\S*페이$/.test(line)) items.push({ kind: "name", name: line });
      else if (/취소/.test(line)) items.push({ kind: "cancel" });
    }
    if (am) items.push({ kind: "amount", value: Number(am[1].replace(/[^\d-]/g, "")) });
  }

  const at = items.flatMap((x, i) => (x.kind === "date" ? [i] : []));
  if (!at.length) return { rows: [], checkAmounts: false };
  const amountsIn = (from: number, to: number) => items.slice(Math.max(from, 0), to).flatMap((x) => (x.kind === "amount" ? [x.value] : []));

  // 한 건 = 가게 이름부터 다음 가게 이름 전까지. 금액이 날짜 앞에 있든 뒤에 있든 그 안에서 찾음 (빈 금액이 있어도 밀리지 않게)
  const starts = at.map((i, k) => {
    for (let n = i - 1; n > (k ? at[k - 1] : -1); n--) if (items[n].kind === "name") return n;
    return i;
  });
  let amounts: (number | undefined)[] = starts.map((i, k) => amountsIn(i, starts[k + 1] ?? items.length)[0]);
  const count = (list: (number | undefined)[]) => list.filter((v) => v !== undefined).length;
  const tail = amountsIn(at[at.length - 1] + 1, items.length); // 금액만 맨 뒤에 몰려 있는 경우
  let checkAmounts = false;
  if (tail.length > 1 && tail.length > count(amounts)) {
    amounts = at.map((_, k) => tail[k]);
    checkAmounts = tail.length !== at.length;
  }

  const rows = at.map((i, k): PastedRow => {
    const d = items[i] as Extract<Item, { kind: "date" }>;
    const end = at[k + 1] ?? items.length;
    const first = items[starts[k]];
    let name = first.kind === "name" ? first.name : "";
    if (amounts[k] === undefined) name = name.replace(/\s+\d[\d,.]*$/, ""); // 가려져서 앞자리만 읽힌 금액
    const value = amounts[k] ?? 0;
    return {
      date: d.date, memo: cleanName(name || d.rest), amount: Math.abs(value),
      cancelled: value < 0 || d.cancelled || items.slice(i + 1, end).some((x) => x.kind === "cancel"),
    };
  });
  return { rows, checkAmounts };
}

// 예전에 같은 가게를 적은 적이 없을 때 쓰는 추천: [가게 이름, 대분류(없어도 됨), 소분류]
const GUESS: [RegExp, string, string][] = [
  [/도시가스|한국전력|수도|전기요금/, "", "공과금"],
  [/텔레콤|케이티|유플러스|통신/, "", "통신비"],
  [/배달의민족|우아한형제들|요기요|쿠팡이츠/, "", "배달"],
  [/스타벅스|에스씨케이컴퍼니|커피|카페|이디야|투썸|베이커리|파리바게|뚜레쥬르|제과|배스킨/i, "", "간식"],
  [/김밥|버거|스시|초밥|식당|치킨|피자|맥도날드|롯데리아|국밥|국수|분식|갈비|반점/, "", "외식"],
  [/마트|홈플러스|슈퍼|유통|농협하나로|편의점|GS25|지에스25|CU|씨유|세븐일레븐|이마트24/i, "", "식료품"],
  [/주유소|오일뱅크|에너지/, "", "주유"],
  [/택시|카카오모빌리티/, "", "택시"],
  [/버스|지하철|코레일|철도|티머니/, "", "대중교통"],
  [/주차/, "", "주차"],
  [/CGV|씨지브이|메가박스|시네마/i, "", "영화공연"],
  [/약국/, "", "약국"],
  [/병원|의원|치과|소아과/, "건강", "병원"],
];
type Cat = { id: string; name: string; type: string; parent_id: string | null };
export function guessCategory(memo: string, cats: Cat[]): string {
  const hit = GUESS.find(([re]) => re.test(memo));
  if (!hit || /동물병원/.test(memo)) return "";
  const found = cats.find((c) => c.type === "expense" && c.name === hit[2] && c.parent_id && (!hit[1] || cats.find((p) => p.id === c.parent_id)?.name === hit[1]));
  return found?.id ?? "";
}
