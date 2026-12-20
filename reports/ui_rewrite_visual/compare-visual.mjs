#!/usr/bin/env node
/**
 * Phase 01–08 — Visual & DOM Geometry Comparison Runner
 *
 * Compares a live implementation URL (e.g. http://localhost:5173) against the
 * IMMUTABLE Phase 00 reference screenshots & DOM metrics captured from PIRIvoice-Lite.html.
 *
 * Features (per START-HERE.md Visual Acceptance Rules 1–3):
 *   - Never writes to or regenerates `reference/`
 *   - Pins Chromium, locale=th-TH, timezone=Asia/Bangkok, DPR=1, disables motion
 *   - Produces actual PNG, side-by-side (Ref | Actual | Diff) PNG, and pixel-diff PNG
 *   - Compares key element rectangles against the 2 CSS pixel triage threshold
 *   - Supports explicit mask selectors ONLY when justified via --mask="selector:reason"
 *
 * Usage:
 *   # Self-test mode (verifies pipeline determinism against PIRIvoice-Lite.html => 0 diff):
 *   node reports/ui_rewrite_visual/compare-visual.mjs --self-test
 *
 *   # Compare live Vue app during Phases 01–08:
 *   node reports/ui_rewrite_visual/compare-visual.mjs --base-url=http://localhost:5173 --phase=01
 *   node reports/ui_rewrite_visual/compare-visual.mjs --base-url=http://localhost:5173 --only=01-student-home
 */
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const HERE = path.dirname(new URL(import.meta.url).pathname)
const CONFIG = JSON.parse(fs.readFileSync(path.join(HERE, 'targets.json'), 'utf8'))
const BASELINE = JSON.parse(fs.readFileSync(path.join(HERE, 'reference-metrics.json'), 'utf8'))

const OUT_ROOT =
  process.env.UI_REWRITE_OUT_DIR ||
  path.resolve(HERE, '../screenshot_capture/out/ui-rewrite')
const REF_DIR = process.env.UI_REWRITE_REFERENCE_DIR || path.join(OUT_ROOT, 'reference')
const ACT_DIR = path.join(OUT_ROOT, 'actual')
const DIFF_DIR = path.join(OUT_ROOT, 'diff')

const args = process.argv.slice(2)
const selfTest = args.includes('--self-test')
const baseUrl = args.find((a) => a.startsWith('--base-url='))?.slice(11) || null
const phaseFilter = args.find((a) => a.startsWith('--phase='))?.slice(8) || null
const onlyFilter = args.find((a) => a.startsWith('--only='))?.slice(7) || null
const maskArgs = args
  .filter((a) => a.startsWith('--mask='))
  .map((a) => {
    const raw = a.slice(7)
    const idx = raw.indexOf(':')
    if (idx <= 0 || !raw.slice(idx + 1).trim()) {
      throw new Error(`--mask requires "selector:justification", got: ${raw}`)
    }
    return { selector: raw.slice(0, idx), reason: raw.slice(idx + 1).trim() }
  })

if (!selfTest && !baseUrl) {
  console.error('✖ Specify --base-url=http://localhost:5173 (or --self-test to verify harness)')
  process.exit(1)
}

fs.mkdirSync(ACT_DIR, { recursive: true })
fs.mkdirSync(DIFF_DIR, { recursive: true })

async function prepareIssue(page, details) {
  await page.locator('.issue-form .choice').nth(details.main).click()
  if (details.sub === undefined) return
  await page.locator('.issue-form .subpick').nth(details.sub).click()
  await page.locator('#it').fill(details.title)
  await page.locator('#ib').fill(details.description)
  const photos = await page.evaluate((heights) => heights.map((height) => {
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#e4e7ec'
    ctx.fillRect(0, 0, canvas.width, height)
    return canvas.toDataURL('image/png').split(',')[1]
  }), details.photos)
  await page.getByLabel('เลือกภาพหลักฐาน').setInputFiles(photos.map((photo, index) => ({
    name: `evidence-${index + 1}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(photo, 'base64'),
  })))
  if (details.review) await page.getByRole('button', { name: 'ตรวจสอบก่อนส่ง' }).click()
  else await page.locator('#ib').blur()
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
    document.fonts.check(reqFont)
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

/**
 * Renders pixel diff + side-by-side (Reference | Actual | Diff) inside a dedicated
 * headless Chromium canvas page so zero extra npm image packages are needed.
 */
async function diffImagesInBrowser(diffPage, refPath, actPath, masks = []) {
  const refB64 = fs.readFileSync(refPath).toString('base64')
  const actB64 = fs.readFileSync(actPath).toString('base64')

  return diffPage.evaluate(
    async ({ refB64: r64, actB64: a64, masks: maskRects }) => {
      const loadImg = (b64) =>
        new Promise((resolve, reject) => {
          const i = new Image()
          i.onload = () => resolve(i)
          i.onerror = reject
          i.src = `data:image/png;base64,${b64}`
        })
      const [refImg, actImg] = await Promise.all([loadImg(r64), loadImg(a64)])
      const w = Math.max(refImg.width, actImg.width)
      const h = Math.max(refImg.height, actImg.height)

      const mkCanvas = (cw, ch) => {
        const c = document.createElement('canvas')
        c.width = cw
        c.height = ch
        return c
      }

      const cRef = mkCanvas(w, h)
      const cAct = mkCanvas(w, h)
      const cDiff = mkCanvas(w, h)
      const ctxRef = cRef.getContext('2d')
      const ctxAct = cAct.getContext('2d')
      const ctxDiff = cDiff.getContext('2d')

      ctxRef.drawImage(refImg, 0, 0)
      ctxAct.drawImage(actImg, 0, 0)

      const dRef = ctxRef.getImageData(0, 0, w, h)
      const dAct = ctxAct.getImageData(0, 0, w, h)
      const dOut = ctxDiff.createImageData(w, h)

      const inMask = (x, y) =>
        maskRects.some((m) => x >= m.x && x <= m.x + m.width && y >= m.y && y <= m.y + m.height)

      let mismatchedPixels = 0
      const totalPixels = w * h

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4
          if (inMask(x, y)) {
            dOut.data[i] = 255
            dOut.data[i + 1] = 220
            dOut.data[i + 2] = 120
            dOut.data[i + 3] = 110
            continue
          }
          const dr = Math.abs(dRef.data[i] - dAct.data[i])
          const dg = Math.abs(dRef.data[i + 1] - dAct.data[i + 1])
          const db = Math.abs(dRef.data[i + 2] - dAct.data[i + 2])
          const da = Math.abs(dRef.data[i + 3] - dAct.data[i + 3])
          if (dr > 2 || dg > 2 || db > 2 || da > 2) {
            mismatchedPixels++
            dOut.data[i] = 220
            dOut.data[i + 1] = 24
            dOut.data[i + 2] = 56
            dOut.data[i + 3] = 255
          } else {
            const lum = Math.round(
              0.299 * dRef.data[i] + 0.587 * dRef.data[i + 1] + 0.114 * dRef.data[i + 2],
            )
            dOut.data[i] = lum
            dOut.data[i + 1] = lum
            dOut.data[i + 2] = lum
            dOut.data[i + 3] = 55
          }
        }
      }
      ctxDiff.putImageData(dOut, 0, 0)

      // Side-by-side: Reference | Actual | Diff with 28px header bar
      const gap = 12
      const headerH = 28
      const cSbs = mkCanvas(w * 3 + gap * 2, h + headerH)
      const ctxSbs = cSbs.getContext('2d')
      ctxSbs.fillStyle = '#1d2130'
      ctxSbs.fillRect(0, 0, cSbs.width, cSbs.height)
      ctxSbs.fillStyle = '#ffffff'
      ctxSbs.font = 'bold 13px sans-serif'
      ctxSbs.fillText(`REFERENCE (${refImg.width}x${refImg.height})`, 8, 19)
      ctxSbs.fillText(`ACTUAL (${actImg.width}x${actImg.height})`, w + gap + 8, 19)
      ctxSbs.fillText(`DIFF (${mismatchedPixels} px mismatched)`, (w + gap) * 2 + 8, 19)
      ctxSbs.drawImage(cRef, 0, headerH)
      ctxSbs.drawImage(cAct, w + gap, headerH)
      ctxSbs.drawImage(cDiff, (w + gap) * 2, headerH)

      return {
        refSize: { width: refImg.width, height: refImg.height },
        actSize: { width: actImg.width, height: actImg.height },
        mismatchedPixels,
        totalPixels,
        diffB64: cDiff.toDataURL('image/png').split(',')[1],
        sbsB64: cSbs.toDataURL('image/png').split(',')[1],
      }
    },
    { refB64, actB64, masks },
  )
}

const browser = await chromium.launch({ headless: true })
const diffCtx = await browser.newContext()
const diffPage = await diffCtx.newPage()
await diffPage.setContent('<!doctype html><html><body></body></html>')

const protoUri = pathToFileURL(CONFIG.prototypePath).href
const summary = []

const selectedTargets = CONFIG.targets.filter((t) => {
  if (phaseFilter && t.phase !== phaseFilter) return false
  if (onlyFilter && !onlyFilter.split(',').some((filter) => t.id.includes(filter))) return false
  if (selfTest && !onlyFilter && !phaseFilter) {
    return ['01-student-home-for-me', '17-sheet-issue-step1-categories', '27-work-room-queue'].includes(
      t.id,
    )
  }
  return true
})

for (const target of selectedTargets) {
  const baseTarget = BASELINE.targets.find((b) => b.id === target.id)
  for (const vpKey of target.viewports) {
    if (selfTest && !['mobile', 'desktop'].includes(vpKey)) continue
    const vp = CONFIG.viewports[vpKey]
    const shotName = `${target.id}--${vpKey}-${vp.width}x${vp.height}.png`
    const refPath = path.join(REF_DIR, shotName)
    if (!fs.existsSync(refPath)) {
      console.error(`✖ Missing immutable reference PNG: ${refPath}`)
      process.exit(1)
    }

    const ctx = await browser.newContext({
      viewport: vp,
      deviceScaleFactor: CONFIG.pinned.deviceScaleFactor,
      locale: CONFIG.pinned.locale,
      timezoneId: CONFIG.pinned.timezoneId,
    })
    const page = await ctx.newPage()
    if (selfTest) {
      await page.goto(`${protoUri}${target.fragment || ''}`, { waitUntil: 'load' })
      if (target.script) await page.evaluate(target.script)
    } else {
      const routePath = Object.entries(target.appRouteParams ?? {}).reduce(
        (path, [key, value]) => path.replace(`:${key}`, encodeURIComponent(String(value))),
        target.appRoute,
      )
      const url = new URL(routePath, baseUrl).href
      if (target.appEmptyBookmarks) {
        await page.route('**/api/**', async (route) => {
          const pathname = new URL(route.request().url()).pathname
          const emptyPage = { items: [], total: 0, page: 1, page_size: 20, pages: 0 }
          const body = pathname === '/api/bookmarks' || pathname.startsWith('/api/me/')
            ? emptyPage : { counts: {}, total: 0 }
          await route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } })
        })
      }
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      if (target.appIssue) await prepareIssue(page, target.appIssue)
      for (const selector of target.appClicks ?? []) await page.locator(selector).first().evaluate((el) => el.click())
      if (target.appClick) await page.locator(target.appClick).press('Enter')
      if (target.appInput) await page.locator(target.appInput.selector).fill(target.appInput.value)
      if (target.appWait) await page.locator(target.appWait).first().waitFor()
      await page.waitForTimeout(600)
    }
    await settlePage(page)

    const actPath = path.join(ACT_DIR, shotName)
    await page.screenshot({ path: actPath })

    // Measure actual bounding rects & compare against 2 CSS px triage threshold
    const geomDiffs = await page.evaluate(
      ({ sels, expected, threshold, appSelectors }) => {
        const diffs = []
        const r2 = (n) => Math.round(n * 100) / 100
        for (const sel of sels) {
          const exp = expected?.[sel]
          if (!exp?.present) continue
          const actualSelector = appSelectors[sel] ?? sel
          const els = Array.from(document.querySelectorAll(actualSelector))
          const el =
            els.find((e) => {
              const cs = getComputedStyle(e)
              const r = e.getBoundingClientRect()
              return cs.display !== 'none' && r.width > 0 && r.height > 0
            }) || els[0]
          if (!el) {
            diffs.push({ selector: sel, actualSelector, issue: 'missing_in_actual', expectedRect: exp.rect })
            continue
          }
          const r = el.getBoundingClientRect()
          const actRect = { x: r2(r.x), y: r2(r.y), width: r2(r.width), height: r2(r.height) }
          const deltas = {
            dx: r2(actRect.x - exp.rect.x),
            dy: r2(actRect.y - exp.rect.y),
            dw: r2(actRect.width - exp.rect.width),
            dh: r2(actRect.height - exp.rect.height),
          }
          if (
            Math.abs(deltas.dx) > threshold ||
            Math.abs(deltas.dy) > threshold ||
            Math.abs(deltas.dw) > threshold ||
            Math.abs(deltas.dh) > threshold
          ) {
            diffs.push({
              selector: sel,
              actualSelector,
              issue: 'geometry_exceeds_2px_triage',
              expectedRect: exp.rect,
              actualRect: actRect,
              deltas,
            })
          }
        }
        return diffs
      },
      {
        sels: target.measure || [],
        appSelectors: selfTest ? {} : target.appMeasure ?? {},
        expected: baseTarget?.captures?.[vpKey]?.elements || {},
        threshold: CONFIG.pinned.geometryTriagePx,
      },
    )

    const maskRects = maskArgs.length
      ? await page.evaluate((mList) => {
          return mList.flatMap((m) =>
            Array.from(document.querySelectorAll(m.selector)).map((el) => {
              const r = el.getBoundingClientRect()
              return { x: r.x, y: r.y, width: r.width, height: r.height, reason: m.reason }
            }),
          )
        }, maskArgs)
      : []

    const imgDiff = await diffImagesInBrowser(diffPage, refPath, actPath, maskRects)
    const diffPath = path.join(DIFF_DIR, shotName.replace(/\.png$/, '--diff.png'))
    const sbsPath = path.join(DIFF_DIR, shotName.replace(/\.png$/, '--sbs.png'))
    fs.writeFileSync(diffPath, Buffer.from(imgDiff.diffB64, 'base64'))
    fs.writeFileSync(sbsPath, Buffer.from(imgDiff.sbsB64, 'base64'))

    summary.push({
      target: target.id,
      viewport: `${vpKey} (${vp.width}x${vp.height})`,
      reference: refPath,
      actual: actPath,
      diff: diffPath,
      sideBySide: sbsPath,
      mismatchedPixels: imgDiff.mismatchedPixels,
      geometryViolations: geomDiffs,
      masksApplied: maskArgs,
    })

    console.log(
      `  ${imgDiff.mismatchedPixels === 0 && geomDiffs.length === 0 ? '✔' : '△'} ${target.id} [${vpKey}] — pixelDiff=${imgDiff.mismatchedPixels}px, geomViolations=${geomDiffs.length}`,
    )
    await ctx.close()
  }
}

await browser.close()

const summaryPath = path.join(OUT_ROOT, 'comparison-report.json')
fs.writeFileSync(summaryPath, JSON.stringify({ ranAt: new Date().toISOString(), selfTest, baseUrl, summary }, null, 2))
console.log(`\n📄 Comparison report written to: ${summaryPath}`)

if (selfTest) {
  const failed = summary.filter((s) => s.mismatchedPixels > 0 || s.geometryViolations.length > 0)
  if (failed.length > 0) {
    console.error('✖ Self-test failed determinism check:', failed)
    process.exit(1)
  }
  console.log('✅ Self-test passed with 0 mismatched pixels and 0 geometry violations!')
}
