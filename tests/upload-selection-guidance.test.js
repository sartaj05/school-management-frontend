import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const dashboard = readFileSync(new URL('../src/pages/DashboardPage.jsx', import.meta.url), 'utf8')
const payment = readFileSync(new URL('../src/pages/FeePaymentPage.jsx', import.meta.url), 'utf8')

test('image and payment uploads show supported types and size before selection', () => {
  assert.equal((dashboard.match(/PNG, JPG, JPEG or WebP · maximum 5 MB/g) || []).length, 3)
  assert.match(dashboard, /accept="\.png,\.jpg,\.jpeg,\.webp"/)
  assert.match(payment, /Payment proof \(optional, PDF or image, max 5 MB\)/)
  assert.match(payment, /accept="\.pdf,\.png,\.jpg,\.jpeg,\.webp"/)
})
