import { test, expect } from '@playwright/test'

test('expired school admin can open billing and complete a renewal', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('school_access_token', 'expired-admin-test-token')
    sessionStorage.setItem('school_session_id', 'expired-admin-test-session')
  })

  let billingReads = 0
  const calls = []
  await page.route('**/api/v1/school/subscription/billing', route => {
    billingReads += 1
    return route.fulfill({ json: {
      success: true,
      school: { name: 'Test School', domain: 'test-school' },
      subscription: {
        plan: 'standard', effective_plan: 'standard',
        status: billingReads === 1 ? 'expired' : 'active',
        effective_status: billingReads === 1 ? 'expired' : 'active',
        plan_ends_at: '2026-12-01T00:00:00Z',
      },
      pricing_available: true,
      plans: [{ key: 'standard', name: 'Standard', price_per_month_inr: 1000 }],
      payments: billingReads === 1 ? [] : [{
        id: 7, plan: 'standard', period_months: 12, amount_inr: '12000',
        status: 'paid', created_at: '2026-12-06T00:00:00Z',
        access_ends_at: '2027-12-06T00:00:00Z',
      }],
    } })
  })
  await page.route('**/api/v1/school/subscription/billing/orders', route => {
    calls.push({ path: 'order', body: route.request().postDataJSON() })
    return route.fulfill({ json: {
      success: true, provider: 'razorpay', key_id: 'test-key',
      order_id: 'order_test_7', amount: 1200000, currency: 'INR',
    } })
  })
  await page.route('**/api/v1/school/subscription/billing/verify', route => {
    calls.push({ path: 'verify', body: route.request().postDataJSON() })
    return route.fulfill({ json: { success: true, message: 'Subscription renewed successfully.' } })
  })
  await page.route('https://checkout.razorpay.com/v1/checkout.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.Razorpay = class {
      constructor(options) { this.options = options }
      on() {}
      open() { void this.options.handler({
        razorpay_order_id: this.options.order_id,
        razorpay_payment_id: 'pay_test_7',
        razorpay_signature: 'test-signature',
      }) }
    }`,
  }))

  await page.goto('/e2e/subscription_billing_harness.html')
  await expect(page.getByRole('heading', { name: 'Subscription and billing' })).toBeVisible()
  await expect(page.getByText('expired', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Renew subscription/ }).click()
  await expect(page.getByRole('status')).toContainText('Subscription renewed successfully.')
  await expect(page.getByText('Paid', { exact: true })).toBeVisible()
  expect(calls).toEqual([
    { path: 'order', body: { plan: 'standard', period_months: 12 } },
    { path: 'verify', body: {
      order_id: 'order_test_7', payment_id: 'pay_test_7', signature: 'test-signature',
    } },
  ])
})

test('cancelled checkout leaves the expired account available for retry', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('school_access_token', 'expired-admin-test-token')
    sessionStorage.setItem('school_session_id', 'expired-admin-test-session')
  })
  let verificationCalls = 0
  await page.route('**/api/v1/school/subscription/billing', route => route.fulfill({ json: {
    success: true,
    subscription: { plan: 'standard', status: 'expired', effective_status: 'expired' },
    pricing_available: true,
    plans: [{ key: 'standard', name: 'Standard', price_per_month_inr: 1000 }],
    payments: [],
  } }))
  await page.route('**/api/v1/school/subscription/billing/orders', route => route.fulfill({ json: {
    success: true, key_id: 'test-key', order_id: 'order_cancelled', amount: 1200000, currency: 'INR',
  } }))
  await page.route('**/api/v1/school/subscription/billing/verify', route => {
    verificationCalls += 1
    return route.fulfill({ json: { success: true } })
  })
  await page.route('https://checkout.razorpay.com/v1/checkout.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.Razorpay = class {
      constructor(options) { this.options = options }
      on() {}
      open() { this.options.modal.ondismiss() }
    }`,
  }))

  await page.goto('/e2e/subscription_billing_harness.html')
  const renew = page.getByRole('button', { name: /Renew subscription/ })
  await expect(renew).toBeEnabled()
  await renew.click()
  await expect(renew).toBeEnabled()
  expect(verificationCalls).toBe(0)
})

test('network retry reuses the idempotency key for the pending order request', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('school_access_token', 'expired-admin-test-token')
    sessionStorage.setItem('school_session_id', 'expired-admin-test-session')
  })
  const orderKeys = []
  let orderAttempts = 0
  await page.route('**/api/v1/school/subscription/billing', route => route.fulfill({ json: {
    success: true,
    subscription: { plan: 'standard', status: 'expired', effective_status: 'expired' },
    pricing_available: true,
    plans: [{ key: 'standard', name: 'Standard', price_per_month_inr: 1000 }],
    payments: [],
  } }))
  await page.route('**/api/v1/school/subscription/billing/orders', route => {
    orderAttempts += 1
    orderKeys.push(route.request().headers()['idempotency-key'])
    if (orderAttempts === 1) return route.fulfill({ status: 503, json: { success: false, message: 'Temporary network failure.' } })
    return route.fulfill({ json: {
      success: true, key_id: 'test-key', order_id: 'order_retry', amount: 1200000, currency: 'INR',
    } })
  })
  await page.route('**/api/v1/school/subscription/billing/verify', route => route.fulfill({ json: { success: true } }))
  await page.route('https://checkout.razorpay.com/v1/checkout.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.Razorpay = class {
      constructor(options) { this.options = options }
      on() {}
      open() { void this.options.handler({
        razorpay_order_id: this.options.order_id,
        razorpay_payment_id: 'pay_retry',
        razorpay_signature: 'test-signature',
      }) }
    }`,
  }))

  await page.goto('/e2e/subscription_billing_harness.html')
  const renew = page.getByRole('button', { name: /Renew subscription/ })
  await renew.click()
  await expect(page.getByRole('alert')).toContainText('Temporary network failure.')
  await renew.click()
  await expect(page.getByText('Subscription renewed successfully.')).toBeVisible()
  expect(orderKeys).toHaveLength(2)
  expect(orderKeys[0]).toBeTruthy()
  expect(orderKeys[1]).toBe(orderKeys[0])
})

test('failed checkout shows provider error without verifying payment', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('school_access_token', 'expired-admin-test-token')
    sessionStorage.setItem('school_session_id', 'expired-admin-test-session')
  })
  let verificationCalls = 0
  await page.route('**/api/v1/school/subscription/billing', route => route.fulfill({ json: {
    success: true,
    subscription: { plan: 'standard', status: 'expired', effective_status: 'expired' },
    pricing_available: true,
    plans: [{ key: 'standard', name: 'Standard', price_per_month_inr: 1000 }],
    payments: [],
  } }))
  await page.route('**/api/v1/school/subscription/billing/orders', route => route.fulfill({ json: {
    success: true, key_id: 'test-key', order_id: 'order_failed', amount: 1200000, currency: 'INR',
  } }))
  await page.route('**/api/v1/school/subscription/billing/verify', route => {
    verificationCalls += 1
    return route.fulfill({ json: { success: true } })
  })
  await page.route('https://checkout.razorpay.com/v1/checkout.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.Razorpay = class {
      constructor(options) { this.options = options }
      on(event, callback) { if (event === 'payment.failed') this.failed = callback }
      open() { this.failed({ error: { description: 'Card declined' } }) }
    }`,
  }))

  await page.goto('/e2e/subscription_billing_harness.html')
  await page.getByRole('button', { name: /Renew subscription/ }).click()
  await expect(page.getByRole('alert')).toContainText('Card declined')
  expect(verificationCalls).toBe(0)
})

test('temporary verification failure leaves the payment visible for reconciliation', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('school_access_token', 'expired-admin-test-token')
    sessionStorage.setItem('school_session_id', 'expired-admin-test-session')
  })
  let billingReads = 0
  await page.route('**/api/v1/school/subscription/billing', route => {
    billingReads += 1
    return route.fulfill({ json: {
      success: true,
      subscription: { plan: 'standard', status: 'expired', effective_status: 'expired' },
      pricing_available: true,
      plans: [{ key: 'standard', name: 'Standard', price_per_month_inr: 1000 }],
      payments: billingReads > 1 ? [{
        id: 8, plan: 'standard', period_months: 12, amount_inr: '12000',
        status: 'created', created_at: '2026-12-06T00:00:00Z',
      }] : [],
    } })
  })
  await page.route('**/api/v1/school/subscription/billing/orders', route => route.fulfill({ json: {
    success: true, key_id: 'test-key', order_id: 'order_pending', amount: 1200000, currency: 'INR',
  } }))
  await page.route('**/api/v1/school/subscription/billing/verify', route => route.fulfill({
    status: 503,
    json: { success: false, message: 'Payment verification is temporarily unavailable.' },
  }))
  await page.route('https://checkout.razorpay.com/v1/checkout.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.Razorpay = class {
      constructor(options) { this.options = options }
      on() {}
      open() { void this.options.handler({
        razorpay_order_id: this.options.order_id,
        razorpay_payment_id: 'pay_pending',
        razorpay_signature: 'test-signature',
      }) }
    }`,
  }))

  await page.goto('/e2e/subscription_billing_harness.html')
  await page.getByRole('button', { name: /Renew subscription/ }).click()
  await expect(page.getByRole('alert')).toContainText('Payment verification is temporarily unavailable.')
  await expect(page.getByText('A payment is awaiting confirmation.')).toBeVisible()
})

test('paid subscription receipt downloads from payment history', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('school_access_token', 'school-admin-test-token')
    sessionStorage.setItem('school_session_id', 'school-admin-test-session')
  })
  let receiptRequested = false
  await page.route('**/api/v1/school/subscription/billing', route => route.fulfill({ json: {
    success: true,
    subscription: { plan: 'standard', status: 'active', effective_status: 'active' },
    pricing_available: true,
    plans: [{ key: 'standard', name: 'Standard', price_per_month_inr: 1000 }],
    payments: [{
      id: 7, plan: 'standard', period_months: 12, amount_inr: '12000',
      status: 'paid', created_at: '2026-12-06T00:00:00Z', access_ends_at: '2027-12-06T00:00:00Z',
    }],
  } }))
  await page.route('**/api/v1/school/subscription/billing/payments/7/receipt', route => {
    receiptRequested = true
    return route.fulfill({
      status: 200,
      contentType: 'application/pdf',
      headers: { 'content-disposition': 'attachment; filename="subscription-receipt-7.pdf"' },
      body: '%PDF-1.4 test receipt',
    })
  })

  await page.goto('/e2e/subscription_billing_harness.html')
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download' }).click()
  const download = await downloadEvent
  expect(receiptRequested).toBe(true)
  expect(download.suggestedFilename()).toBe('subscription-receipt-7.pdf')
})
