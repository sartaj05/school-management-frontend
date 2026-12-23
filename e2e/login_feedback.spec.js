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

test('sign-in shows progress and an actionable failure message', async ({ page }) => {
  let finishLogin
  await page.route('**/auth/login', route => new Promise(resolve => {
    finishLogin = async () => {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Check your school, email, and password.' }) })
      resolve()
    }
  }))
  await page.goto('/login')
  await page.locator('input[name="school_domain"]').fill('demo-school')
  await page.locator('input[type="email"]').fill('user@example.test')
  await page.locator('input[name="password"]').fill('incorrect-password')
  await page.getByRole('button', { name: /sign in securely/i }).click()
  await expect(page.getByRole('button', { name: /verifying/i })).toBeVisible()
  await expect(page.locator('.login-button-spinner')).toBeVisible()
  await finishLogin()
  await expect(page.getByRole('alert')).toContainText(/check your school/i)
})
