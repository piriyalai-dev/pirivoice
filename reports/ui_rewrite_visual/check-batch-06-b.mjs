import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'

const base = process.argv[2] ?? 'http://127.0.0.1:5189'
const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '..', '..')
const outRoot = path.join(root, 'reports/screenshot_capture/out/ui-rewrite')
const out = path.join(outRoot, 'batch-06-b')
const reference = path.join(outRoot, 'reference')

function hashReferenceDir(dir) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.png'))
    .sort()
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

const targets = ['40-work-admin-people']

const merged = { ranAt: new Date().toISOString(), baseUrl: base, summary: [] }

for (const target of targets) {
  const result = spawnSync(
    process.execPath,
    [path.join(here, 'compare-visual.mjs'), `--base-url=${base}`, `--only=${target}`],
    {
      env: {
        ...process.env,
        UI_REWRITE_OUT_DIR: out,
        UI_REWRITE_REFERENCE_DIR: reference,
      },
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

const config = JSON.parse(fs.readFileSync(path.join(here, 'targets.json')))
const geometry = []
const browser = await chromium.launch()
try {
  for (const width of [320, 390, 480, 481, 760, 761, 768, 945, 946, 1366]) {
    const height = width === 320 ? 740 : width === 768 ? 1024 : width === 1366 ? 768 : 844
    const page = await browser.newPage({
      viewport: { width, height },
      locale: 'th-TH',
      timezoneId: 'Asia/Bangkok',
      deviceScaleFactor: 1,
    })
    const legacy = []
    page.on('request', (request) => {
      if (/\/src\/(layouts|components|views)\//.test(request.url())) legacy.push(request.url())
    })
    for (const target of config.targets.filter((item) => targets.includes(item.id))) {
      await page.goto(new URL(target.appRoute, base).href, { waitUntil: 'domcontentloaded' })
      if (target.appWait) await page.waitForSelector(target.appWait, { timeout: 10000 })
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      )
      if (overflow) throw new Error(`horizontal overflow at ${target.id} ${width}x${height}`)
      await page.evaluate(() => document.fonts.ready.then(() => true))
      const rects = {}
      for (const selector of target.measure) {
        rects[selector] = await page.locator(selector).first().boundingBox()
        if (!rects[selector]) throw new Error('missing ' + selector)
      }
      geometry.push({ id: target.id, width, height, overflow, rects })
    }
    if (legacy.length > 0) {
      throw new Error(`legacy visual modules requested at ${width}: ${legacy.join(', ')}`)
    }
    await page.close()
  }

  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(new URL('/app/students', base).href)
  await page.locator('#memberList button').first().click()
  await page.getByText('แก้ไขสมาชิก', { exact: true }).waitFor()
  await page.close()
} finally {
  await browser.close()
}

const afterRef = hashReferenceDir(reference)
if (afterRef.digest !== beforeRef.digest) {
  throw new Error('Reference directory hash changed!')
}

fs.writeFileSync(path.join(out, 'geometry.json'), JSON.stringify(geometry, null, 2) + '\n')
console.log(
  `Batch 06-B visual + responsive check passed (${merged.summary.length} captures, ${geometry.length} geometry checks, ref SHA-256=${afterRef.digest})`,
)
