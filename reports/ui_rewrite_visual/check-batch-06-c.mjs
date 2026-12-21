import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const out = path.join(
  root,
  "reports/screenshot_capture/out/ui-rewrite/batch-06-c",
);
const reference = path.join(path.dirname(out), "reference");
const base = process.argv[2] || "http://127.0.0.1:5196";
fs.mkdirSync(out, { recursive: true });
function digest() {
  const hash = createHash("sha256");
  const files = fs
    .readdirSync(reference)
    .filter((f) => f.endsWith(".png"))
    .sort();
  if (files.length !== 141) throw Error("Incomplete reference");
  for (const f of files)
    hash.update(f).update(fs.readFileSync(path.join(reference, f)));
  return hash.digest("hex");
}
const original = digest();
if (
  original !==
  "113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498"
)
  throw Error("Unexpected reference hash");
const compare = spawnSync(
  process.execPath,
  [
    path.join(here, "compare-visual.mjs"),
    "--base-url=" + base,
    "--only=41-work,42-work,43-work",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      UI_REWRITE_REFERENCE_DIR: reference,
      UI_REWRITE_OUT_DIR: out,
    },
  },
);
if (compare.status !== 0) process.exit(compare.status ?? 1);
const report = JSON.parse(
  fs.readFileSync(path.join(out, "comparison-report.json"), "utf8"),
);
if (report.summary.length !== 6 || digest() !== original)
  throw Error("Incomplete comparison");
for (const row of report.summary)
  for (const f of [row.actual, row.sideBySide, row.diff]) fs.accessSync(f);
const config = JSON.parse(fs.readFileSync(path.join(here, "targets.json")));
const geometry = [];
const browser = await chromium.launch();
try {
  for (const width of [360, 390, 768, 1366]) {
    const height = width === 1366 ? 768 : 844;
    const page = await browser.newPage({
      viewport: {width, height}, locale: "th-TH", timezoneId: "Asia/Bangkok",
    });
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    page.on("request", request => {
      if (/\/src\/(layouts|views|components)\//.test(request.url())) failures.push(request.url());
    });
    for (const t of config.targets.filter(t => /^(41|42|43)-/.test(t.id))) {
      await page.goto(new URL(t.appRoute, base).href);
      await page.locator(t.appWait).first().waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const rects = {};
      for (const selector of t.measure) {
        const actual = t.appMeasure?.[selector] ?? selector;
        rects[actual] = await page.locator(actual).first().boundingBox();
        if (!rects[actual]) throw Error("Missing " + actual);
      }
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
        throw Error("Overflow " + t.id + " " + width);
      geometry.push({ id:t.id, width, height, rects });
      if (t.id.startsWith("42-")) {
        await page.locator("dialog .primary").click();
        await page.getByText(/กานต์ ใจดี/).waitFor();
      }
      if (t.id.startsWith("43-")) {
        await page.locator("main button.line").first().click();
        await page.locator("dialog[open] pre").first().waitFor();
      }
    }
    if (failures.length) throw Error(failures.join("\n"));
    await page.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(out,"geometry.json"), JSON.stringify(geometry,null,2));
if (process.argv.includes("--scan")) {
  const keys = [
    "academicReference",
    "peopleReference",
    "dashboardReference",
    "notificationsReference",
    "eventReference",
    "issueReference",
    "boardReference",
    "referenceAdapter",
    "fixture-visual-test-token",
    "fixture_student",
    "VITE_UI_FIXTURE",
    "trace-1",
    "trace-2",
    "audit-1",
    "audit-2",
    "แสงทอง",
  ];
  const dist = path.join(root, "frontend/dist");
  let count = 0;
  for (const name of fs.readdirSync(dist, { recursive: true })) {
    const file = path.join(dist, name);
    if (!fs.statSync(file).isFile()) continue;
    count++;
    const bytes = fs.readFileSync(file);
    for (const key of keys)
      if (name.includes(key) || bytes.includes(key))
        throw Error("Fixture in " + name + " " + key);
  }
  console.log("Fixture scan:", count, "files,", keys.length, "markers, 0 hits");
}
