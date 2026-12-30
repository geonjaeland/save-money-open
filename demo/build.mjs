// 체험판 만들기: 실제 앱 화면(app/, components/, lib/)을 브라우저에서만 도는 파일 하나로 묶어 docs/demo 에 넣습니다.
//   npm install --no-save esbuild@0.25 buffer@6 fflate@0.8 && node demo/build.mjs
import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const shim = (f) => path.join(root, "demo/shims", f);

// 새 가계부의 기본 분류는 실제 설치에 쓰는 SQL 에서 그대로 가져옴
const sql = await readFile(path.join(root, "supabase/migrations/001_init.sql"), "utf8");
const lists = [...sql.matchAll(/jsonb_array_elements\('(\[[\s\S]*?\])'::jsonb\)/g)].map((m) => JSON.parse(m[1]));
const income = [...sql.matchAll(/\(hid, '([^']+)',\s*'income', '([^']+)', '([^']+)', \d+\)/g)].map((m) => m.slice(1, 4));
if (lists.length !== 2 || !income.length) throw new Error("001_init.sql 에서 기본 분류를 찾지 못했어요");

const replaceOnce = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`바꿀 곳을 찾지 못했어요: ${from}`);
  return text.replace(from, to);
};

const plugin = {
  name: "demo",
  setup(b) {
    const map = {
      "next/link": "link.tsx", "next/navigation": "navigation.ts", "next/cache": "navigation.ts", "node:zlib": "zlib.ts",
      "@/lib/supabase/server": "supabase.ts", "@/lib/supabase/client": "supabase.ts",
    };
    b.onResolve({ filter: /^(next\/|node:zlib$|@\/lib\/supabase\/)/ }, (a) => {
      if (!map[a.path]) throw new Error(`체험판에 없는 모듈이에요: ${a.path} (${a.importer})`);
      return { path: shim(map[a.path]) };
    });
    // 서버 액션: 브라우저에서 바로 실행하고, redirect() 는 화면 이동으로 바꿈
    b.onLoad({ filter: /\/app\/.*actions\.ts$/ }, async ({ path: file }) => {
      const code = await readFile(file, "utf8");
      const names = [...code.matchAll(/^export async function (\w+)/gm)].map((m) => m[1]);
      return {
        loader: "ts", resolveDir: path.dirname(file),
        contents: `import { action as $action } from ${JSON.stringify(shim("navigation.ts"))};\n`
          + code.replace(/^export async function /gm, "async function ")
          + `\n${names.map((n) => `const $${n} = $action(${n});`).join("\n")}\nexport { ${names.map((n) => `$${n} as ${n}`).join(", ")} };`,
      };
    });
    b.onLoad({ filter: /export-form\.tsx$/ }, async ({ path: file }) => ({
      loader: "tsx", resolveDir: path.dirname(file),
      contents: `import { apiFetch as fetch, download } from ${JSON.stringify(path.join(root, "demo/export.ts"))};\n`
        + replaceOnce(await readFile(file, "utf8"), "location.href = url(format)", "void download(url(format))"),
    }));
  },
};

await build({
  entryPoints: [path.join(root, "demo/main.tsx")], outfile: path.join(root, "docs/demo/app.js"),
  bundle: true, minify: true, format: "iife", target: "es2022", jsx: "automatic", charset: "utf8", legalComments: "eof",
  tsconfig: path.join(root, "tsconfig.json"), plugins: [plugin], logLevel: "warning",
  inject: [shim("buffer.ts")],
  define: {
    "process.env.NODE_ENV": '"production"',
    __EXPENSE__: JSON.stringify(lists[0]), __ASSETS__: JSON.stringify(lists[1]), __INCOME__: JSON.stringify(income),
  },
});
await writeFile(path.join(root, "docs/demo/style.css"), await readFile(path.join(root, "app/globals.css"), "utf8") + await readFile(path.join(root, "demo/demo.css"), "utf8"));
console.log("docs/demo 를 새로 만들었어요.");
