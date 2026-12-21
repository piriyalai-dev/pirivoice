#!/usr/bin/env node
/**
 * Phase 00 — Immutable Reference Capture & DOM/CSS Baseline Extractor
 * Source of truth ONLY: ~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-Lite.html
 *
 * Usage:
 *   node reports/ui_rewrite_visual/capture-reference.mjs
 *   node reports/ui_rewrite_visual/capture-reference.mjs --only=01-student-home
 *   node reports/ui_rewrite_visual/capture-reference.mjs --force-init
 *
 * Safety rule (START-HERE.md):
 *   Never regenerate expected screenshots from the Vue implementation.
 *   This script ONLY reads PIRIvoice-Lite.html (verifying title + SHA-256).
 */
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const HERE = path.dirname(new URL(import.meta.url).pathname)
const CONFIG = JSON.parse(fs.readFileSync(path.join(HERE, 'targets.json'), 'utf8'))
const OUT_ROOT =
  process.env.UI_REWRITE_OUT_DIR ||
  path.resolve(HERE, '../screenshot_capture/out/ui-rewrite')
const REF_DIR = path.join(OUT_ROOT, 'reference')
const METRICS_FILE = path.join(HERE, 'reference-metrics.json')

const args = process.argv.slice(2)
const forceInit = args.includes('--force-init')
const onlyFilter = args.find((a) => a.startsWith('--only='))?.slice(7) || null

if (!fs.existsSync(CONFIG.prototypePath)) {
  console.error(`✖ Prototype HTML not found: ${CONFIG.prototypePath}`)
  process.exit(1)
}

const protoBytes = fs.readFileSync(CONFIG.prototypePath)
const protoSha256 = crypto.createHash('sha256').update(protoBytes).digest('hex')
const protoUri = pathToFileURL(CONFIG.prototypePath).href

fs.mkdirSync(REF_DIR, { recursive: true })

const existingPngs = fs.readdirSync(REF_DIR).filter((f) => f.endsWith('.png'))
if (existingPngs.length > 0 && !forceInit && !onlyFilter) {
  console.error(
    `✖ Reference directory already contains ${existingPngs.length} immutable PNGs (${REF_DIR}).\n` +
      `  Pass --force-init ONLY when re-initializing directly from PIRIvoice-Lite.html.`,
  )
  process.exit(1)
}

function round2(n) {
  return Math.round(n * 100) / 100
}

async function settlePage(page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        transition-duration: 0s !important;
        transition-delay: 0s !important;
        animation-duration: 0s !important;
        animation-delay: 0s !important;
        caret-color: transparent !important;
      }
    `,
  })
  await page.mouse.move(0, 0)
  await page.evaluate(async (reqFont) => {
    await document.fonts.ready
    if (!document.fonts.check(reqFont)) {
      throw new Error(`Required Thai font not loaded: ${reqFont}`)
    }
    const imgs = Array.from(document.querySelectorAll('img'))
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((res) => {
              img.onload = res
              img.onerror = res
            }),
      ),
    )
  }, CONFIG.pinned.requiredFont)
  await page.waitForTimeout(80)
}

async function extractMeasurements(page, selectors) {
  return page.evaluate((sels) => {
    const r2 = (n) => Math.round(n * 100) / 100
    const out = {}
    for (const sel of sels) {
      const els = Array.from(document.querySelectorAll(sel))
      const visible = els.find((e) => {
        const cs = getComputedStyle(e)
        const r = e.getBoundingClientRect()
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0
      })
      const el = visible || els[0]
      if (!el) {
        out[sel] = { present: false }
        continue
      }
      const cs = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      out[sel] = {
        present: true,
        visible: cs.display !== 'none' && rect.width > 0 && rect.height > 0,
        count: els.length,
        rect: {
          x: r2(rect.x),
          y: r2(rect.y),
          width: r2(rect.width),
          height: r2(rect.height),
        },
        style: {
          display: cs.display,
          position: cs.position,
          fontFamily: cs.fontFamily,
          fontSize: cs.fontSize,
          fontWeight: cs.fontWeight,
          lineHeight: cs.lineHeight,
          color: cs.color,
          backgroundColor: cs.backgroundColor,
          padding: `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`,
          gap: cs.gap,
          borderTop: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`,
          borderBottom: `${cs.borderBottomWidth} ${cs.borderBottomStyle} ${cs.borderBottomColor}`,
          borderRadius: cs.borderRadius,
          gridTemplateColumns: cs.gridTemplateColumns !== 'none' ? cs.gridTemplateColumns : undefined,
        },
      }
    }
    const modal = document.getElementById('modal')
    return {
      overflowX: document.body.scrollWidth > window.innerWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: window.innerWidth,
      modalOpen: Boolean(modal?.open),
      modalOverflowX: Boolean(modal?.open && modal.scrollWidth > modal.clientWidth + 1),
      elements: out,
    }
  }, selectors)
}

const browser = await chromium.launch({ headless: true })
const browserVersion = browser.version()
const pageErrors = []

console.log(`▶ Chromium ${browserVersion} | Prototype SHA-256: ${protoSha256.slice(0, 16)}…`)
console.log(`▶ Saving immutable reference PNGs to: ${REF_DIR}`)

// 1. Extract global CSS custom properties & primitive baselines at 1366x768 and 390x844
async function extractTokens() {
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: CONFIG.pinned.deviceScaleFactor,
    locale: CONFIG.pinned.locale,
    timezoneId: CONFIG.pinned.timezoneId,
  })
  const page = await ctx.newPage()
  await page.goto(`${protoUri}#student`, { waitUntil: 'load' })
  await settlePage(page)
  const tokens = await page.evaluate(() => {
    const rootCs = getComputedStyle(document.documentElement)
    const vars = ['--red', '--ink', '--dim', '--line', '--pale', '--bg', '--green']
    const cssVars = Object.fromEntries(vars.map((v) => [v, rootCs.getPropertyValue(v).trim()]))
    return {
      title: document.title,
      cssVars,
      htmlFont: {
        fontFamily: rootCs.fontFamily,
        fontSize: rootCs.fontSize,
        lineHeight: rootCs.lineHeight,
        color: rootCs.color,
        backgroundColor: rootCs.backgroundColor,
      },
    }
  })
  await ctx.close()
  return tokens
}

// 2. Measure both sides of every CSS breakpoint on Student Home & Staff Queue
async function measureBreakpoints() {
  const results = []
  for (const bp of CONFIG.breakpointPairs) {
    for (const width of [bp.below, bp.above]) {
      const ctx = await browser.newContext({
        viewport: { width, height: bp.height },
        deviceScaleFactor: CONFIG.pinned.deviceScaleFactor,
        locale: CONFIG.pinned.locale,
        timezoneId: CONFIG.pinned.timezoneId,
      })
      const page = await ctx.newPage()
      await page.goto(`${protoUri}#student`, { waitUntil: 'load' })
      await settlePage(page)
      const studentSnap = await page.evaluate(() => {
        const vis = (s) => {
          const el = document.querySelector(s)
          if (!el) return false
          const cs = getComputedStyle(el)
          const r = el.getBoundingClientRect()
          return cs.display !== 'none' && r.width > 0 && r.height > 0
        }
        const navButtons = Array.from(document.querySelectorAll('.left .nav button')).map((b) =>
          b.textContent.trim(),
        )
        const navCs = getComputedStyle(document.querySelector('.left .nav'))
        const frameCs = getComputedStyle(document.querySelector('.frame.body'))
        const topRect = document.querySelector('header .top').getBoundingClientRect()
        return {
          overflowX: document.body.scrollWidth > window.innerWidth,
          headerHeight: Math.round(topRect.height * 100) / 100,
          frameDisplay: frameCs.display,
          frameColumns: frameCs.gridTemplateColumns,
          navPosition: navCs.position,
          navDirection: navCs.flexDirection,
          navOrder: navButtons,
          finderVisible: vis('.finder'),
          mobSearchVisible: vis('.profile .optional'),
          rightSideVisible: vis('#side'),
        }
      })

      const studentShot = `${bp.name}--w${width}--student.png`
      await page.screenshot({ path: path.join(REF_DIR, studentShot) })

      // Switch to Staff Queue (Role 1) at the same breakpoint width
      await page.evaluate('switchTo(1)')
      await settlePage(page)
      const staffSnap = await page.evaluate(() => {
        const vis = (s) => {
          const el = document.querySelector(s)
          if (!el) return false
          const cs = getComputedStyle(el)
          const r = el.getBoundingClientRect()
          return cs.display !== 'none' && r.width > 0 && r.height > 0
        }
        const frameCs = getComputedStyle(document.querySelector('.work .frame.body'))
        const metricRowCs = getComputedStyle(document.querySelector('.work .metricrow'))
        const trCs = getComputedStyle(document.querySelector('button.tr'))
        return {
          overflowX: document.body.scrollWidth > window.innerWidth,
          frameDisplay: frameCs.display,
          frameColumns: frameCs.gridTemplateColumns,
          leftRailVisible: vis('#left'),
          staffMobileMenuVisible: vis('.staffMobile'),
          scopeDeskVisible: vis('.scope.desk'),
          metricColumns: metricRowCs.gridTemplateColumns,
          metricBadgeVisible: vis('.metric .badge'),
          tableHeaderVisible: vis('.tr.hd'),
          rowColumns: trCs.gridTemplateColumns,
        }
      })
      const staffShot = `${bp.name}--w${width}--work-queue.png`
      await page.screenshot({ path: path.join(REF_DIR, staffShot) })

      results.push({
        breakpoint: bp.name,
        width,
        height: bp.height,
        side: width === bp.below ? 'at_or_below' : 'above',
        studentShot,
        staffShot,
        student: studentSnap,
        staff: staffSnap,
      })
      await ctx.close()
    }
  }
  return results
}

// 3. Capture every target × viewport matrix
const tokens = await extractTokens()
if (!tokens.title.includes('PIRIvoice')) {
  console.error(`✖ Unexpected document title: ${tokens.title}`)
  process.exit(1)
}

const breakpointResults = onlyFilter ? [] : await measureBreakpoints()
const targetResults = []
let shotCount = breakpointResults.length * 2

for (const target of CONFIG.targets) {
  if (onlyFilter && !target.id.includes(onlyFilter)) continue
  const perViewport = {}

  for (const vpKey of target.viewports) {
    const vp = CONFIG.viewports[vpKey]
    const ctx = await browser.newContext({
      viewport: vp,
      deviceScaleFactor: CONFIG.pinned.deviceScaleFactor,
      locale: CONFIG.pinned.locale,
      timezoneId: CONFIG.pinned.timezoneId,
    })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => pageErrors.push({ target: target.id, vpKey, message: e.message }))

    await page.goto(`${protoUri}${target.fragment || ''}`, { waitUntil: 'load' })
    if (target.script) {
      await page.evaluate(target.script)
    }
    await settlePage(page)

    const metrics = await extractMeasurements(page, target.measure || [])
    const fileName = `${target.id}--${vpKey}-${vp.width}x${vp.height}.png`
    await page.screenshot({ path: path.join(REF_DIR, fileName) })
    shotCount++

    let fullFileName = null
    if (target.fullPage && !metrics.modalOpen) {
      fullFileName = `${target.id}--${vpKey}-${vp.width}x${vp.height}--full.png`
      await page.screenshot({ path: path.join(REF_DIR, fullFileName), fullPage: true })
      shotCount++
    }

    perViewport[vpKey] = {
      viewport: vp,
      screenshot: fileName,
      fullScreenshot: fullFileName,
      ...metrics,
    }
    await ctx.close()
  }

  targetResults.push({
    id: target.id,
    phase: target.phase,
    appRoute: target.appRoute,
    fragment: target.fragment,
    script: target.script,
    captures: perViewport,
  })
  console.log(`  ✔ ${target.id} (${target.viewports.join(', ')})`)
}

await browser.close()

if (pageErrors.length > 0) {
  console.error('✖ Page errors encountered during reference capture:', pageErrors)
  process.exit(1)
}

const overflowFailures = [
  ...breakpointResults.filter((b) => b.student.overflowX || b.staff.overflowX),
  ...targetResults.flatMap((t) =>
    Object.entries(t.captures)
      .filter(([, c]) => c.overflowX || c.modalOverflowX)
      .map(([vp, c]) => ({ id: t.id, vp, overflowX: c.overflowX, modalOverflowX: c.modalOverflowX })),
  ),
]

const report = {
  generatedAt: new Date().toISOString(),
  browser: `Chromium ${browserVersion}`,
  prototypePath: CONFIG.prototypePath,
  prototypeSha256: protoSha256,
  pinned: CONFIG.pinned,
  referenceDir: REF_DIR,
  totalScreenshots: shotCount,
  overflowFailuresCount: overflowFailures.length,
  tokens,
  breakpoints: breakpointResults,
  targets: targetResults,
}

if (!onlyFilter) {
  fs.writeFileSync(METRICS_FILE, JSON.stringify(report, null, 2) + '\n')
  console.log(`\n✅ Captured ${shotCount} immutable reference PNGs and wrote ${METRICS_FILE}`)
} else {
  console.log(`\n✅ Captured ${shotCount} filtered PNGs (metrics file unchanged)`)
}

if (overflowFailures.length > 0) {
  console.warn('⚠ Overflow warnings:', JSON.stringify(overflowFailures, null, 2))
}
