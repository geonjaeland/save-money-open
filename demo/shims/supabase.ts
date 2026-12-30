// 진짜 Supabase 대신 브라우저 메모리에 있는 예시 데이터를 씁니다. 아무 곳에도 보내지 않아요.
import { db } from "../db";

const client = {
  from: (table: string) => db.from(table),
  rpc: (name: string, args?: Record<string, string>) => db.rpc(name, args),
  auth: {
    getClaims: async () => ({ data: { claims: { sub: db.me, email: db.email } } }),
    signOut: async () => ({ error: null }),
  },
  channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
  removeChannel: () => {},
};
export const createClient = () => client;
