#!/usr/bin/env node
// ตรวจภาพ Batch 03-B (targets 10, 11, 20) และ regression 17–19 โดยไม่แตะ reference/
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const base = process.argv[2] ?? 'http://127.0.0.1:5179'
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..')
const outRoot = path.join(root, 'reports/screenshot_capture/out/ui-rewrite')
const out = path.join(outRoot, 'batch-03-b')
const reference = path.join(outRoot, 'reference')
const targets = [
  '10-student-me-issues',
  '11-student-me-saved-empty',
  '20-sheet-ticket-student-own',
  '17-sheet-issue-step1-categories',
  '18-sheet-issue-step2-details',
  '19-sheet-issue-step3-review',
]
fs.mkdirSync(out, { recursive: true })
const merged = { ranAt: new Date().toISOString(), baseUrl: base, summary: [] }
for (const target of targets) {
  const result = spawnSync(
    process.execPath,
    [path.join(root, 'reports/ui_rewrite_visual/compare-visual.mjs'), `--base-url=${base}`, `--only=${target}`],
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
  fs.writeFileSync(path.join(out, `comparison-${target}.json`), JSON.stringify(report, null, 2) + '\n')
  for (const row of report.summary) {
    for (const file of [row.actual, row.diff, row.sideBySide]) {
      if (!fs.existsSync(file)) throw new Error(`missing visual artifact: ${file}`)
    }
  }
}
fs.writeFileSync(path.join(out, 'comparison-report.json'), JSON.stringify(merged, null, 2) + '\n')
console.log(`✓ ${merged.summary.length} ภาพ บันทึกที่ ${path.relative(root, out)}/comparison-report.json`)
