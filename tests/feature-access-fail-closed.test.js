import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('React gated navigation fails closed while server entitlements load', () => {
  const source = readFileSync(new URL('../src/pages/DashboardPage.jsx', import.meta.url), 'utf8')
  assert.match(source, /const serverEnabled = name => isSuper \|\| \(featureMatrix \? featureMatrix\[name\]\?\.enabled === true : false\)/)
  assert.match(source, /school-session-refreshed/)
  assert.match(source, /setRolePermissions\(Array\.isArray\(result\.permissions\) \? result\.permissions : \[\]\)/)
  assert.doesNotMatch(source, /localPlanAllows/)
})

test('successful access-token refresh asks the dashboard to reload server permissions', () => {
  const source = readFileSync(new URL('../src/lib/api.js', import.meta.url), 'utf8')
  assert.match(source, /typeof window\.dispatchEvent === 'function'[\s\S]*school-session-refreshed/)
})
