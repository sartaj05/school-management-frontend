import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const dashboard = readFileSync(new URL('../src/pages/DashboardPage.jsx', import.meta.url), 'utf8')
const payments = readFileSync(new URL('../src/pages/FeePaymentPage.jsx', import.meta.url), 'utf8')
const admissions = readFileSync(new URL('../src/components/AdmissionManagement.jsx', import.meta.url), 'utf8')

test('date and time fields explain their stored format and timezone', () => {
  assert.match(dashboard, /saved as YYYY-MM-DD/)
  assert.match(dashboard, /school's local timezone/)
  assert.match(payments, /Choose the date shown on the payment record; saved as YYYY-MM-DD/)
  assert.match(admissions, /Uses the school local timezone/)
  assert.match(admissions, /type="datetime-local"/)
})
