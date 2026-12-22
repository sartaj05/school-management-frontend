import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/components/DashboardPieCharts.jsx', import.meta.url), 'utf8')

test('donut accessible name includes a readable category and percentage summary', () => {
  assert.match(source, /const summary = series\.map/)
  assert.match(source, /\$\{item\.percentage\.toFixed\(1\)\}%/)
  assert.match(source, /aria-label=\{`\$\{chart\.title\}, total/)
})
