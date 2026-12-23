import { expect, test } from '@playwright/test'

const env = globalThis.process?.env ?? {}

test('staging site signs in and loads a tenant workflow from the deployed API', async ({ page }) => {
  const apiBase = env.STAGING_API_BASE_URL
  expect(apiBase, 'STAGING_API_BASE_URL must point to the deployed staging API').toBeTruthy()
  const readinessUrl = new URL('/health/ready', apiBase).toString()
  const readiness = await page.request.get(readinessUrl)
  expect(readiness.ok(), `Staging API readiness returned HTTP ${readiness.status()}`).toBeTruthy()
  const readinessBody = await readiness.json()
  expect(readinessBody.status, 'Staging API readiness must be ready before login').toBe('ready')

  await page.goto('/login')
  await page.locator('input[name="school_domain"]').fill(env.STAGING_E2E_SCHOOL_DOMAIN)
  await page.locator('input[name="email"]').fill(env.STAGING_E2E_ADMIN_EMAIL)
  await page.locator('input[name="password"]').fill(env.STAGING_E2E_ADMIN_PASSWORD)
  await page.getByRole('button', { name: /sign in securely/i }).click()
  await page.waitForURL('**/dashboard')
  await expect(page.locator('.dashboard-main')).toBeVisible()
  await expect(page.locator('.sidebar')).toContainText('Students')
  await page.getByRole('button', { name: 'Fees', exact: true }).click()
  await expect(page.getByText('Collection register')).toBeVisible()

  const accessToken = await page.evaluate(() => sessionStorage.getItem('school_access_token'))
  expect(accessToken, 'Login must store an access token before logout').toBeTruthy()
  await page.getByTitle('Log out').click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/login$/)

  const revokedSession = await page.request.get(new URL('/auth/profile', apiBase).toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  expect(revokedSession.status(), 'The API must reject the access token revoked by sign-out').toBe(401)
})

test('staging login remains usable at mobile and desktop widths', async ({ page }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 900 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/login')
    await expect(page.locator('input[name="school_domain"]')).toBeVisible()
    await expect(page.locator('input[name="email"]')).toBeVisible()
    await expect(page.locator('input[name="password"]')).toBeVisible()
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }))
    expect(dimensions.content, `Page must not overflow at ${viewport.width}px`).toBeLessThanOrEqual(dimensions.viewport + 1)
  }
})
