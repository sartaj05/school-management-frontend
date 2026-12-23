import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

test('fee center opens direct-payment flow and preserves receipt and historical refund actions', () => {
  const api = source('src/lib/api.js')
  const screen = source('src/components/FeeManagement.jsx')
  for (const contract of ['createFeeGatewayOrder', 'verifyFeeGatewayPayment', 'downloadAdminFeeReceipt']) assert.match(api, new RegExp(contract))
  for (const contract of ['openFeePayment', 'Receipt', 'Refund', 'SchoolPaymentSettings']) assert.match(screen, new RegExp(contract))
})

test('fee summaries and invoices show INR totals, paid amounts, balances, and status labels', () => {
  const screen = source('src/components/FeeManagement.jsx')
  assert.match(screen, /currency: 'INR'/)
  assert.match(screen, /Paid \/ Balance \(INR\)/)
  assert.match(screen, /money\(item\.paid_amount\)/)
  assert.match(screen, /money\(item\.balance\)/)
  assert.match(screen, /statusLabel\(item\.status\)/)
})
