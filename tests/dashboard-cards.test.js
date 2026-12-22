import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const page = readFileSync(new URL('../src/pages/DashboardPage.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/dashboard-design.css', import.meta.url), 'utf8')

test('summary cards navigate to a relevant workflow and expose interaction states', () => {
  assert.match(page, /className="dashboard-stat-card"[^>]*key=\{label\} onClick=\{\(\)=>onNavigate\(target\)\}/)
  assert.match(page, /aria-label=\{`\$\{label\}: \$\{value\}/)
  assert.match(css, /\.dashboard-stat-card:hover/)
  assert.match(css, /\.dashboard-stat-card:focus-visible/)
  assert.match(css, /\.dashboard-stat-card:active/)
})
