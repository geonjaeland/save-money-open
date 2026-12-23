// 신용카드 월별 사용액 목록 (매월 1일 ~ 말일 기준)
import Link from "next/link";
import type { CardMonth } from "@/lib/card";
import { won, monthLabel } from "@/lib/format";

export default function CardMonthly({ cardId, months, thisMonth }: { cardId: string; months: CardMonth[]; thisMonth: string }) {
  const max = Math.max(1, ...months.map((m) => m.billed));
  const shown = months.filter((m, i) => i === 0 || m.spent || m.refund || m.paid);
  const total = months.reduce((s, m) => s + m.billed, 0);
  const used = months.filter((m) => m.billed > 0);

  return (
    <section className="section">
      <div className="section-title">
        <span>월별 카드값 (매월 1일~말일 사용분)</span>
        <span>최근 {months.length}개월 평균 {won(used.length ? Math.round(total / used.length) : 0)}</span>
      </div>
      <div className="list">
        {shown.map((m) => (
          <Link key={m.month} href={`/history?month=${m.month}&acc=${cardId}`} className="cell">
            <span className="cell-main">
              <div className="cell-title">
                {monthLabel(m.month)}
                {m.month === thisMonth && <span className="badge" style={{ marginLeft: 6 }}>사용 중</span>}
              </div>
              <div className="bar"><span style={{ width: `${Math.max(0, (m.billed / max) * 100)}%` }} /></div>
              <div className="cell-sub">
                사용 {won(m.spent)} ({m.count}건)
                {m.refund > 0 && ` · 환불·할인 ${won(m.refund)}`}
                {m.prepaid > 0 && ` · 선결제 ${won(m.prepaid)}`}
              </div>
              {m.paid > 0 && <div className="cell-sub">이 달에 낸 카드값 {won(m.paid)}</div>}
            </span>
            <span className="cell-value expense">{won(m.billed)}</span>
          </Link>
        ))}
      </div>
      <p className="section-foot">
        오른쪽 금액은 다음 달에 빠져나갈 카드값이에요 = 사용 − 환불·할인 − 선결제.
        카드로 미리 돈을 넣었다면 이체할 때 ‘선결제’를 체크하거나 메모에 ‘선결제’를 적어 주세요.
        카드할인이 다른 달 카드값에서 빠졌다면 그 할인 내역의 날짜를 그 달로 바꿔 주세요.
      </p>
    </section>
  );
}
