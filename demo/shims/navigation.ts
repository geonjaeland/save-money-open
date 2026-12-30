// next/navigation · next/cache 를 대신하는 작은 주소 관리 (주소는 # 뒤에 둠 → 새로 고쳐도 404 가 안 남)
import { useMemo, useSyncExternalStore } from "react";

export class Redirect extends Error { constructor(public to: string) { super("redirect"); } }
export class NotFound extends Error {}

let version = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const read = () => (location.hash.startsWith("#/") ? location.hash.slice(1) : "/");

export const subscribe = (f: () => void) => { listeners.add(f); return () => void listeners.delete(f); };
export const snapshot = () => `${version} ${read()}`;
window.addEventListener("hashchange", emit);

export function go(to: string, replace = false) {
  if (to === read()) { version++; emit(); return; }
  if (replace) { history.replaceState(null, "", `#${to}`); emit(); }
  else location.hash = to;
}
export function refresh() { version++; emit(); }
export const revalidatePath = (..._: unknown[]) => refresh();

export function redirect(to: string): never { throw new Redirect(to); }
export function notFound(): never { throw new NotFound(); }

export const useUrl = () => useSyncExternalStore(subscribe, read);
export const usePathname = () => useUrl().split("?")[0];
export const useRouter = () => useMemo(() => ({
  push: (to: string) => go(to), replace: (to: string) => go(to, true), refresh, back: () => history.back(),
}), []);

// 서버 액션 감싸기: redirect() 를 만나면 화면을 옮기고 끝냄
export function action<A extends unknown[], R>(fn: (...a: A) => Promise<R>) {
  return async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (e) {
      if (!(e instanceof Redirect)) throw e;
      go(e.to);
      return {} as R;
    }
  };
}
