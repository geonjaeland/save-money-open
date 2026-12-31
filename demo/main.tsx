// 체험판 입구: 주소에 맞는 앱 화면(서버 컴포넌트)을 브라우저에서 실행해 보여 줍니다.
import { startTransition, useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import AppLayout from "@/app/(app)/layout";
import Home from "@/app/(app)/page";
import Accounts from "@/app/(app)/accounts/page";
import Assets from "@/app/(app)/assets/page";
import AssetNew from "@/app/(app)/assets/new/page";
import AssetGroups from "@/app/(app)/assets/groups/page";
import Transfer from "@/app/(app)/assets/transfer/page";
import Asset from "@/app/(app)/assets/[id]/page";
import AssetEdit from "@/app/(app)/assets/[id]/edit/page";
import AssetPay from "@/app/(app)/assets/[id]/pay/page";
import AssetMature from "@/app/(app)/assets/[id]/mature/page";
import Export from "@/app/(app)/export/page";
import History from "@/app/(app)/history/page";
import Import from "@/app/(app)/import/page";
import New from "@/app/(app)/new/page";
import Plan from "@/app/(app)/plan/page";
import PlanNew from "@/app/(app)/plan/new/page";
import PlanCategories from "@/app/(app)/plan/categories/page";
import PlanDetail from "@/app/(app)/plan/[id]/page";
import Recurring from "@/app/(app)/recurring/page";
import RecurringNew from "@/app/(app)/recurring/new/page";
import RecurringEdit from "@/app/(app)/recurring/[id]/page";
import Search from "@/app/(app)/search/page";
import Settings from "@/app/(app)/settings/page";
import Categories from "@/app/(app)/settings/categories/page";
import Stats from "@/app/(app)/stats/page";
import Tx from "@/app/(app)/tx/[id]/page";
import { go, NotFound, Redirect, snapshot, subscribe } from "./shims/navigation";

type Page = (props: any) => ReactNode | Promise<ReactNode>;
const ROUTES: [string, Page][] = [
  ["/", Home], ["/accounts", Accounts as Page], ["/assets", Assets], ["/assets/new", AssetNew], ["/assets/groups", AssetGroups], ["/assets/transfer", Transfer],
  ["/assets/:id", Asset], ["/assets/:id/edit", AssetEdit], ["/assets/:id/pay", AssetPay], ["/assets/:id/mature", AssetMature],
  ["/export", Export], ["/history", History], ["/new", New], ["/import", Import],
  ["/plan", Plan], ["/plan/new", PlanNew], ["/plan/categories", PlanCategories], ["/plan/:id", PlanDetail],
  ["/recurring", Recurring], ["/recurring/new", RecurringNew], ["/recurring/:id", RecurringEdit],
  ["/search", Search], ["/settings", Settings], ["/settings/categories", Categories], ["/stats", Stats], ["/tx/:id", Tx],
  ["/login", () => <Message title="체험판에서 나왔어요" text="다시 들어오면 처음 예시로 시작해요." again />],
];

function Message({ title, text, again }: { title: string; text: string; again?: boolean }) {
  return (
    <div className="card demo-msg">
      <h2>{title}</h2>
      <p className="muted">{text}</p>
      <a className="btn" href="#/" onClick={() => { if (again) setTimeout(() => location.reload()); }}>{again ? "다시 체험하기" : "홈으로"}</a>
    </div>
  );
}

async function render(url: string): Promise<ReactNode> {
  const [path, query = ""] = url.split("?");
  for (const [pattern, page] of ROUTES) {
    const m = path.match(new RegExp(`^${pattern.replace(":id", "([^/]+)")}$`));
    if (m) return page({ params: Promise.resolve({ id: m[1] }), searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(query))) });
  }
  throw new NotFound();
}

function App() {
  const snap = useSyncExternalStore(subscribe, snapshot);
  const url = snap.slice(snap.indexOf(" ") + 1);
  const path = url.split("?")[0];
  const [view, setView] = useState<{ path: string; node: ReactNode } | null>(null);

  useEffect(() => {
    let old = false;
    (async () => {
      let page: ReactNode;
      try {
        page = await render(url);
      } catch (e) {
        if (old) return;
        if (e instanceof Redirect) return go(e.to, true);
        if (!(e instanceof NotFound)) console.error(e);
        page = <Message title="화면을 찾을 수 없어요" text="지워졌거나 체험판을 새로 열어서 사라졌을 수 있어요." />;
      }
      const node = await AppLayout({
        children: (
          <>
            <p className="demo-bar"><span><b>체험판</b> 이름과 금액은 모두 예시예요. 적은 내용은 저장되지 않고 새로 고치면 처음으로 돌아가요.</span> <a href="../">소개와 설치 방법</a></p>
            <div key={path}>{page}</div>
          </>
        ),
      });
      if (!old) startTransition(() => setView({ path, node }));
    })();
    return () => { old = true; };
  }, [snap, url, path]);

  const shown = view?.path;
  useLayoutEffect(() => { if (shown) scrollTo(0, 0); }, [shown]);
  return view?.node ?? null;
}

// <form action="/search"> 처럼 주소로 보내는 폼
document.addEventListener("submit", (e) => {
  const form = e.target as HTMLFormElement;
  const to = form.getAttribute("action");
  if (e.defaultPrevented || !to?.startsWith("/")) return;
  e.preventDefault();
  go(`${to}?${new URLSearchParams(new FormData(form) as never)}`);
});

createRoot(document.getElementById("app")!).render(<App />);
