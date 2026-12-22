import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const page = readFileSync(new URL('../src/pages/DashboardPage.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('directory sorting announces active direction and sorts the visible list', () => {
  assert.match(page, /aria-sort=\{sort\.key === key/)
  assert.match(page, /sortHeader\('name', 'Name \/ title'\)/)
  assert.match(page, /const sortedRows = \[\.\.\.rows\]\.sort/)
  assert.match(page, /sortedRows\.map/)
  assert.match(page, /Name A to Z/)
  assert.match(page, /Name Z to A/)
  assert.match(css, /\.directory-sort-button:focus-visible/)
})
