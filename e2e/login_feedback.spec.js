import { expect, test } from '@playwright/test'

test('sign-in exposes password visibility and account recovery controls', async ({ page }) => {
  await page.goto('/login')
  const password = page.locator('input[name="password"]')
  await expect(password).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await expect(password).toHaveAttribute('type', 'password')

  await page.getByRole('button', { name: /forgot.*password/i }).click()
  await expect(page.getByRole('heading', { name: /forgot.*password/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /send reset instructions/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /back to sign in/i })).toBeVisible()
})
