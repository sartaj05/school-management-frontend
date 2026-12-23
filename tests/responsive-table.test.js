import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const dashboard = readFileSync(new URL('../src/pages/DashboardPage.jsx', import.meta.url), 'utf8')

test('generic directory records use cards on phone widths and a table on larger screens', () => {
  assert.match(dashboard, /className="table-wrap responsive-data-table"/)
  assert.match(dashboard, /className="responsive-data-cards"/)
  assert.match(css, /@media\s*\(max-width:\s*600px\)\s*\{[^}]*\.responsive-data-table\s*\{display:none\}/)
  assert.match(css, /\.responsive-data-card>div>b\{[^}]*overflow-wrap:anywhere/)
})
