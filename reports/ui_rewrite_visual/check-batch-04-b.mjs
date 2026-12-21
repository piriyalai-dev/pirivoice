import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:5184";
const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, "..", "..");
const outRoot = path.join(root, "reports/screenshot_capture/out/ui-rewrite");
const out = path.join(outRoot, "batch-04-b");
const reference = path.join(outRoot, "reference");

function hashReferenceDir(dir) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".png"))
    .sort();
  const hash = crypto.createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update(fs.readFileSync(path.join(dir, file)));
  }
  return { count: files.length, digest: hash.digest("hex") };
}

const beforeRef = hashReferenceDir(reference);
if (beforeRef.count !== 141) {
  throw new Error(
    `Expected 141 immutable reference PNGs, got ${beforeRef.count}`,
  );
}

fs.mkdirSync(out, { recursive: true });

const targets = [
  "27-work-room-queue",
  "28-work-deputy-queue",
  "29-work-grade-queue",
  "10-student-me-issues",
  "11-student-me-saved-empty",
  "20-sheet-ticket-student-own",
  "30-work-ticket-unassigned",
  "31-work-ticket-receive-countdown",
  "32-work-ticket-in-progress-steps",
  "33-work-council-publication-review",
];

const merged = { ranAt: new Date().toISOString(), baseUrl: base, summary: [] };

for (const target of targets) {
  const result = spawnSync(
    process.execPath,
    [
      path.join(here, "compare-visual.mjs"),
      `--base-url=${base}`,
      `--only=${target}`,
    ],
    {
      env: {
        ...process.env,
        UI_REWRITE_OUT_DIR: out,
        UI_REWRITE_REFERENCE_DIR: reference,
      },
      encoding: "utf8",
    },
  );
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  if (result.status !== 0) process.exit(result.status ?? 1);

  const reportPath = path.join(out, "comparison-report.json");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  merged.summary.push(...report.summary);
  fs.writeFileSync(
    path.join(out, `comparison-${target}.json`),
    JSON.stringify(report, null, 2) + "\n",
  );
  for (const row of report.summary) {
    for (const file of [row.actual, row.diff, row.sideBySide]) {
      if (!fs.existsSync(file))
        throw new Error(`missing visual artifact: ${file}`);
    }
  }
}

fs.writeFileSync(
  path.join(out, "comparison-report.json"),
  JSON.stringify(merged, null, 2) + "\n",
);

const config = JSON.parse(fs.readFileSync(path.join(here, "targets.json")));
const metrics = JSON.parse(
  fs.readFileSync(path.join(here, "reference-metrics.json")),
);
const geometry = [];
const browser = await chromium.launch();
try {
  for (const width of [320, 390, 480, 481, 760, 761, 768, 945, 946, 1366]) {
    const height =
      width === 320 ? 740 : width === 768 ? 1024 : width === 1366 ? 768 : 844;
    const page = await browser.newPage({
      viewport: { width, height },
      locale: "th-TH",
      timezoneId: "Asia/Bangkok",
      deviceScaleFactor: 1,
    });
    const legacy = [];
    page.on("request", (request) => {
      if (/\/src\/(layouts|components|views)\//.test(request.url()))
        legacy.push(request.url());
    });
    for (const target of config.targets.filter((item) =>
      /^3[0-3]-/.test(item.id),
    )) {
      await page.goto(new URL(target.appRoute, base).href, {
        waitUntil: "domcontentloaded",
      });
      for (const selector of target.appClicks ?? [])
        await page.locator(selector).click();
      await page.locator(target.appWait).waitFor();
      await page.evaluate(() => document.fonts.ready);
      const actual = await page.evaluate((selectors) => {
        const dialog = document.querySelector("dialog[open]");
        const measurements = {};
        for (const selector of selectors) {
          const el = document.querySelector(selector);
          const { x, y, width, height } = el.getBoundingClientRect();
          const {
            fontFamily,
            fontSize,
            lineHeight,
            padding,
            gap,
            borderRadius,
            border,
          } = getComputedStyle(el);
          measurements[selector] = {
            x,
            y,
            width,
            height,
            fontFamily,
            fontSize,
            lineHeight,
            padding,
            gap,
            borderRadius,
            border,
          };
        }
        return {
          measurements,
          overflow: dialog.scrollWidth - dialog.clientWidth,
        };
      }, target.measure);
      const ref = metrics.targets.find((row) => row.id === target.id);
      const viewport =
        width === 390 ? "mobile" : width === 1366 ? "desktop" : null;
      const deltas = {};
      if (viewport) {
        for (const selector of target.measure) {
          const expected = ref.captures[viewport].elements[selector].rect;
          deltas[selector] = Object.fromEntries(
            ["x", "y", "width", "height"].map((key) => [
              key,
              Number(
                (actual.measurements[selector][key] - expected[key]).toFixed(2),
              ),
            ]),
          );
        }
      }
      geometry.push({ width, height, target: target.id, ...actual, deltas });
      if (actual.overflow > 0 || legacy.length)
        throw new Error(
          JSON.stringify({
            width,
            target: target.id,
            overflow: actual.overflow,
            legacy,
          }),
        );
    }
    await page.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(
  path.join(out, "geometry.json"),
  JSON.stringify(geometry, null, 2) + "\n",
);
const afterRef = hashReferenceDir(reference);
if (beforeRef.digest !== afterRef.digest) throw new Error("Reference changed");
console.log(afterRef);
if (merged.summary.some((row) => row.geometryViolations.length))
  process.exitCode = 1;
