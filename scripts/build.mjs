import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { pagePolicy } from "../shared/security.mjs";
const out = new URL("../dist/", import.meta.url);
const base = (process.env.API_BASE_URL || "").trim();
if (
  base &&
  (!/^https:\/\//.test(base) ||
    new URL(base).origin !== base.replace(/\/$/, ""))
)
  throw Error("API_BASE_URL must be an HTTPS origin with no path");
await mkdir(out, { recursive: true });
await cp(new URL("../public/", import.meta.url), out, { recursive: true });
await cp(new URL("../shared/", import.meta.url), new URL("shared/", out), {
  recursive: true,
});
await writeFile(
  new URL("config.mjs", out),
  "export const apiBase = " + JSON.stringify(base.replace(/\/$/, "")) + ";\n",
);
await writeFile(new URL(".nojekyll", out), "");
const home = new URL("index.html", out);
const html = await readFile(home, "utf8");
await writeFile(home, html.replace("<head>", '<head>\n<meta http-equiv="Content-Security-Policy" content="' + pagePolicy(base) + '">'));
console.log("Built static site in dist/");
