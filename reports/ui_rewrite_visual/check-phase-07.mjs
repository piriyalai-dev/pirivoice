import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const out = path.join(root, 'reports/screenshot_capture/out/ui-rewrite/phase-07')
const inferredOut = path.join(out, 'inferred')
const reference = path.join(path.dirname(out), 'reference')
const base = process.argv[2] || 'http://127.0.0.1:5198'
const previewBase = process.argv[3] || 'http://127.0.0.1:5199'

fs.mkdirSync(inferredOut, { recursive: true })

function digest() {
  const hash = createHash('sha256')
  const files = fs.readdirSync(reference).filter((f) => f.endsWith('.png')).sort()
  if (files.length !== 141) throw Error('Incomplete reference')
  for (const f of files) hash.update(f).update(fs.readFileSync(path.join(reference, f)))
  return hash.digest('hex')
}

const original = digest()
if (original !== '113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498') {
  throw Error('Unexpected reference hash')
}

const compare = spawnSync(
  process.execPath,
  [path.join(here, 'compare-visual.mjs'), '--base-url=' + base, '--only=26-sheet,45-work'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      UI_REWRITE_REFERENCE_DIR: reference,
      UI_REWRITE_OUT_DIR: out,
    },
  },
)
if (compare.status !== 0) process.exit(compare.status ?? 1)

const report = JSON.parse(fs.readFileSync(path.join(out, 'comparison-report.json'), 'utf8'))
if (report.summary.length !== 4 || digest() !== original) {
  throw Error('Incomplete comparison')
}
for (const row of report.summary) {
  for (const f of [row.actual, row.sideBySide, row.diff]) fs.accessSync(f)
}

const config = JSON.parse(fs.readFileSync(path.join(here, 'targets.json'), 'utf8'))
const geometry = []
const browser = await chromium.launch()

try {
  for (const width of [360, 390, 768, 1366]) {
    const height = width === 1366 ? 768 : 844
    const page = await browser.newPage({
      viewport: { width, height },
      locale: 'th-TH',
      timezoneId: 'Asia/Bangkok',
    })
    const failures = []
    page.on('pageerror', (error) => failures.push(error.message))
    page.on('request', (request) => {
      if (/\/src\/(layouts|views|components)\//.test(request.url())) {
        failures.push(`Legacy visual module requested: ${request.url()}`)
      }
    })

    for (const t of config.targets.filter((t) => /^(26|45)-/.test(t.id))) {
      await page.goto(new URL(t.appRoute, base).href)
      await page.locator(t.appWait).first().waitFor()
      await page.evaluate(() => document.fonts.ready.then(() => true))
      const rects = {}
      for (const selector of t.measure) {
        const actual = t.appMeasure?.[selector] ?? selector
        rects[actual] = await page.locator(actual).first().boundingBox()
        if (!rects[actual]) throw Error(`Missing ${actual} on ${t.id}`)
      }
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
        throw Error(`Overflow ${t.id} at ${width}`)
      }
      geometry.push({ id: t.id, width, height, rects })
    }

    if (failures.length) throw Error(failures.join('\n'))
    await page.close()
  }

  // Capture Inferred Screens (390x844 and 1366x768)
  const inferredRoutes = [
    { id: 'inferred-landing', baseUrl: previewBase, path: '/', wait: '#public-stats' },
    { id: 'inferred-login', baseUrl: previewBase, path: '/login', wait: '#login-username' },
    { id: 'inferred-more', baseUrl: base, path: '/app/more', wait: 'main .titlebar' },
    { id: 'inferred-profile-edit', baseUrl: base, path: '/app/profile/edit', wait: '#profile-first-name' },
    { id: 'inferred-profile-password', baseUrl: base, path: '/app/profile/password', wait: '#old-password' },
    { id: 'inferred-playbook-reader', baseUrl: base, path: '/app/playbooks/vol1', wait: '.pv-reader-bar' },
  ]

  for (const vp of [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'desktop', width: 1366, height: 768 },
  ]) {
    const page = await browser.newPage({
      viewport: { width: vp.width, height: vp.height },
      locale: 'th-TH',
      timezoneId: 'Asia/Bangkok',
    })
    await page.route('**/api/**', async (route) => {
      const url = route.request().url()
      if (url.includes('/api/v1/public/stats/trend')) {
        return route.fulfill({ json: [{ date: '2026-12-20T00:00:00Z', count: 4 }] })
      }
      if (url.includes('/api/v1/public/stats')) {
        return route.fulfill({
          json: {
            total_issues: 24,
            resolved_issues: 18,
            routed_issues: 6,
            resolved_rate_percent: 75,
            avg_resolve_hours: 14,
            active_talk_threads: 5,
            active_votes: 2,
          },
        })
      }
      if (url.includes('/api/v1/public/resolved-cases')) {
        return route.fulfill({ json: [] })
      }
      if (url.includes('/api/v1/public/announcements')) {
        return route.fulfill({
          json: [{ id: '1', message: 'ประกาศเปิดภาคเรียนที่ 2', priority: 'normal' }],
        })
      }
      if (url.includes('/api/students/me/profile')) {
        return route.fulfill({
          json: {
            id: 1,
            student_id: '41001',
            student_no: 1,
            prefix: 'นาย',
            first_name: 'ต้นกล้า',
            last_name: 'พิริยะ',
            nickname: 'กล้า',
            class_role: 'student',
            staff_level: null,
            status: 'active',
            room_id: 401,
            room_code: 'ม.4/1',
            room_name: 'ม.4/1',
            level: 'ม.4',
            username: '41001',
            full_name: 'ต้นกล้า พิริยะ',
            phone_number: '0812345678',
            email: null,
            avatar: null,
          },
        })
      }
      return route.fulfill({ json: {} })
    })

    for (const item of inferredRoutes) {
      await page.goto(new URL(item.path, item.baseUrl).href)
      await page.locator(item.wait).first().waitFor()
      await page.evaluate(() => document.fonts.ready.then(() => true))
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
        throw Error(`Overflow ${item.id} at ${vp.name}`)
      }
      await page.screenshot({
        path: path.join(inferredOut, `${item.id}--${vp.name}.png`),
      })
    }
    await page.close()
  }
} finally {
  await browser.close()
}

fs.writeFileSync(path.join(out, 'geometry.json'), JSON.stringify(geometry, null, 2))

if (process.argv.includes('--scan')) {
  const keys = [
    'academicReference',
    'peopleReference',
    'dashboardReference',
    'notificationsReference',
    'eventReference',
    'issueReference',
    'boardReference',
    'referenceAdapter',
    'fixture-visual-test-token',
    'fixture_student',
    'VITE_UI_FIXTURE',
    'trace-1',
    'trace-2',
    'audit-1',
    'audit-2',
    'แสงทอง',
  ]
  const dist = path.join(root, 'frontend/dist')
  let fileCount = 0
  const hits = []
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else {
        fileCount += 1
        const text = fs.readFileSync(full, 'utf8')
        for (const k of keys) {
          if (entry.name.includes(k) || text.includes(k)) {
            hits.push({ file: path.relative(dist, full), key: k })
          }
        }
      }
    }
  }
  walk(dist)
  if (hits.length) {
    throw Error(`Fixture markers leaked into dist/: ${JSON.stringify(hits)}`)
  }
  console.log(`Fixture scan clean: ${fileCount} files, ${keys.length} markers, 0 hits`)
}
