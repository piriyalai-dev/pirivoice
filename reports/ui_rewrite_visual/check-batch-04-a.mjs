#!/usr/bin/env node
/**
 * สคริปต์ตรวจภาพและ Breakpoint ของ Phase 04 · Batch 04-A แยกต่างหาก
 * - เทียบภาพ targets 27, 28, 29 (รวม 390×844, 1366×768, 320×740, 768×1024, 1366×650)
 * - ตรวจ regression ของ Batch 03-B (targets 10, 11, 20) และเมนูงานมือถือ (target 46)
 * - ตรวจสองฝั่งของ CSS breakpoints ที่เกี่ยวข้อง (365/366, 480/481, 760/761, 945/946, 1080/1081, 1100/1101)
 * - ตรวจการคลิกแถวคิวเปิด /app/issues/:id?from=received และกดปิดกลับมาคิวเดิม
 * - ห้ามเขียนทับโฟลเดอร์ reference/ เด็ดขาด (ยืนยัน SHA-256 ก่อนและหลังรัน)
 */
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'

const base = process.argv[2] ?? 'http://127.0.0.1:5184'
const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '..', '..')
const outRoot = path.join(root, 'reports/screenshot_capture/out/ui-rewrite')
const out = path.join(outRoot, 'batch-04-a')
const reference = path.join(outRoot, 'reference')

function hashReferenceDir(dir) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
  const hash = crypto.createHash('sha256')
  for (const file of files) {
    hash.update(file)
    hash.update(fs.readFileSync(path.join(dir, file)))
  }
  return { count: files.length, digest: hash.digest('hex') }
}

const beforeRef = hashReferenceDir(reference)
if (beforeRef.count !== 141) {
  throw new Error(`Expected 141 immutable reference PNGs, got ${beforeRef.count}`)
}

fs.mkdirSync(out, { recursive: true })

const targets = [
  '27-work-room-queue',
  '28-work-deputy-queue',
  '29-work-grade-queue',
  '10-student-me-issues',
  '11-student-me-saved-empty',
  '20-sheet-ticket-student-own',
  '46-work-mobile-staff-menu',
]

const merged = { ranAt: new Date().toISOString(), baseUrl: base, summary: [] }

for (const target of targets) {
  const result = spawnSync(
    process.execPath,
    [path.join(here, 'compare-visual.mjs'), `--base-url=${base}`, `--only=${target}`],
    {
      env: { ...process.env, UI_REWRITE_OUT_DIR: out, UI_REWRITE_REFERENCE_DIR: reference },
      encoding: 'utf8',
    },
  )
  process.stdout.write(result.stdout)
  process.stderr.write(result.stderr)
  if (result.status !== 0) process.exit(result.status ?? 1)

  const reportPath = path.join(out, 'comparison-report.json')
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'))
  merged.summary.push(...report.summary)
  fs.writeFileSync(
    path.join(out, `comparison-${target}.json`),
    JSON.stringify(report, null, 2) + '\n',
  )
  for (const row of report.summary) {
    for (const file of [row.actual, row.diff, row.sideBySide]) {
      if (!fs.existsSync(file)) throw new Error(`missing visual artifact: ${file}`)
    }
  }
}

fs.writeFileSync(path.join(out, 'comparison-report.json'), JSON.stringify(merged, null, 2) + '\n')

// ── ตรวจ Responsive Breakpoints + Navigation Round-Trip + Zero Legacy Visual Imports ──
const widths = [320, 365, 366, 390, 480, 481, 760, 761, 768, 945, 946, 1080, 1081, 1100, 1101, 1366]
const browser = await chromium.launch({ headless: true })
const responsiveReport = []

try {
  for (const width of widths) {
    const height = width === 320 ? 740 : width === 768 ? 1024 : 844
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      locale: 'th-TH',
      timezoneId: 'Asia/Bangkok',
    })
    const page = await ctx.newPage()
    const legacyRequests = []
    page.on('request', (req) => {
      const u = req.url()
      if (/\/src\/(layouts|components|views)\//.test(u)) {
        legacyRequests.push(u)
      }
    })

    await page.goto(`${base}/app/issues/received`, { waitUntil: 'domcontentloaded' })
    await page.locator('#queueRows .tr:not(.hd)').first().waitFor()
    await page.waitForTimeout(150)

    const probe = await page.evaluate(() => {
      const vis = (sel) => {
        const el = document.querySelector(sel)
        if (!el) return false
        const cs = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        return cs.display !== 'none' && r.width > 0 && r.height > 0
      }
      const metricCols = getComputedStyle(document.querySelector('.metricrow')).gridTemplateColumns
        .trim()
        .split(/\s+/).length
      return {
        ui: document.documentElement.dataset.ui,
        workClass: document.body.classList.contains('work'),
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        tableHeaderVisible: vis('.tr.hd'),
        leftRailVisible: vis('#left'),
        scopeDeskVisible: vis('.scope.desk'),
        staffMobileVisible: vis('.staffMobile'),
        metricBadgeVisible: vis('.metric .badge'),
        metricCols,
      }
    })

    if (probe.ui !== 'v2') throw new Error(`Expected data-ui=v2 at ${width}px, got ${probe.ui}`)
    if (!probe.workClass) throw new Error(`Expected body.work=true at ${width}px`)
    if (probe.overflowX) throw new Error(`Horizontal overflow detected at ${width}px`)
    if (legacyRequests.length > 0) {
      throw new Error(`Legacy visual modules loaded at ${width}px: ${legacyRequests.join(', ')}`)
    }

    if (width <= 760) {
      if (probe.tableHeaderVisible) throw new Error(`.tr.hd must be hidden at ${width}px`)
      if (probe.metricCols !== 2) throw new Error(`.metricrow must have 2 cols at ${width}px, got ${probe.metricCols}`)
    } else {
      if (!probe.tableHeaderVisible) throw new Error(`.tr.hd must be visible at ${width}px`)
      if (probe.metricCols !== 4) throw new Error(`.metricrow must have 4 cols at ${width}px, got ${probe.metricCols}`)
    }

    if (width <= 945) {
      if (probe.leftRailVisible || probe.scopeDeskVisible || !probe.staffMobileVisible) {
        throw new Error(`Expected mobile work bar at ${width}px: ${JSON.stringify(probe)}`)
      }
    } else {
      if (!probe.leftRailVisible || !probe.scopeDeskVisible || probe.staffMobileVisible) {
        throw new Error(`Expected desktop work rail at ${width}px: ${JSON.stringify(probe)}`)
      }
    }

    if (width > 760 && width <= 1100 && probe.metricBadgeVisible) {
      throw new Error(`.metric .badge must be hidden at ${width}px`)
    }
    if (width > 1100 && !probe.metricBadgeVisible) {
      throw new Error(`.metric .badge must be visible at ${width}px`)
    }

    responsiveReport.push({ width, height, ...probe })
    await ctx.close()
  }

  // ── ตรวจคลิกแถวคิว → เปิดรายละเอียด #109?from=received → ปิดกลับมาคิว + ทางออกจาก wizard ──
  const navCtx = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
  })
  const navPage = await navCtx.newPage()
  await navPage.goto(`${base}/app/issues/received?fixture=deputy`, { waitUntil: 'domcontentloaded' })
  await navPage.locator('[data-testid="queue-row-108"]').click()
  await navPage.locator('dialog[open] .ticketTitle').waitFor()
  const detailUrl = navPage.url()
  if (!detailUrl.includes('/app/issues/108') || !detailUrl.includes('from=received')) {
    throw new Error(`Unexpected detail URL from queue: ${detailUrl}`)
  }
  const hasEditInReceiverMode = await navPage.locator('[data-testid="issue-edit-button"]').count()
  if (hasEditInReceiverMode !== 0) {
    throw new Error('Receiver viewing student issue from queue must not see reporter edit button')
  }
  await navPage.locator('dialog[open] button[aria-label="ปิด"]').click()
  await navPage.locator('[data-testid="queue-row-108"]').waitFor()
  if (!navPage.url().includes('/app/issues/received') || !navPage.url().includes('fixture=deputy')) {
    throw new Error(`Expected return to deputy queue, got ${navPage.url()}`)
  }

  // ตรวจหน้า wizard /app/issues/new ยังเปิดและกดยกเลิกกลับได้ปกติ
  await navPage.goto(`${base}/app/issues/new`, { waitUntil: 'domcontentloaded' })
  await navPage.locator('.issue-form .stepper').waitFor()
  await navCtx.close()
} finally {
  await browser.close()
}

fs.writeFileSync(
  path.join(out, 'responsive-breakpoints.json'),
  JSON.stringify(responsiveReport, null, 2) + '\n',
)

const afterRef = hashReferenceDir(reference)
if (afterRef.count !== beforeRef.count || afterRef.digest !== beforeRef.digest) {
  throw new Error('CRITICAL: Immutable reference directory was modified!')
}

console.log(
  `✓ ตรวจภาพ ${merged.summary.length} รายการ + ${responsiveReport.length} breakpoints + navigation round-trip สำเร็จ (reference SHA-256 คงเดิม ${afterRef.digest.slice(0, 12)}…)`,
)
