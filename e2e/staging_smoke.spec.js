import { expect, test } from '@playwright/test'

const env = globalThis.process?.env ?? {}

test('staging site signs in and loads a tenant workflow from the deployed API', async ({ page }) => {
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
})
