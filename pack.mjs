// SPDX-License-Identifier: MIT
import { readFileSync as read, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const [out] = process.argv.slice(2);
if (!out || !out.endsWith(".html")) throw Error("Specify an output HTML file");
const root = fileURLToPath(new URL("./", import.meta.url));
const get = (file) => read(root + file, "utf8");
const panels = execFileSync("bun", ["build", "sheets.jsx", "--production", "--minify"], {
  cwd: root,
  encoding: "utf8",
}).replace(/^ +$/gm, "").replaceAll(/<\/script/gi, "<\\/script");
const images = Array.from(
  { length: 7 },
  (_, i) => "data:image/jpeg;base64," + read(root + "assets/" + i + ".jpg").toString("base64"),
);
const js = JSON.stringify(images).replaceAll("<", "\\u003c");
writeFileSync(
  out,
  `<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#417fed"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">
<title>Sam’s Inbox</title><style>${get("style.css")}</style>
<body><svg style="display:none">${get("icons.svg")}</svg>
<header></header><main></main><div id="fab"></div><aside role="status"></aside><div id="panels"></div><input type="file" hidden accept=".json" id="import">
<script>const images=${js}</script>
<script>${get("motion.js")}</script>
<script>${panels}</script>
<script>${get("app.js")}</script></body></html>
<!-- ${get("assets/lucide.txt")} ${get("assets/credits.txt")} ${get("assets/sheet-licenses.txt")} -->`,
  { mode: 0o600 },
);
