import test from 'node:test'
import assert from 'node:assert/strict'
import { validateApiEnvironmentUrls } from '../scripts/check-api-environments.mjs'

test('distinct staging and production API origins pass', () => {
  assert.deepEqual(validateApiEnvironmentUrls(
    'https://api-staging.example.test/api/v1',
    'https://api.example.test/api/v1',
    { requireBoth: true },
  ), [])
})

test('same API origin is rejected as an environment mix-up', () => {
  assert.match(validateApiEnvironmentUrls(
    'https://api.example.test/api/v1',
    'https://api.example.test/api/v1',
  ).join(' '), /different origins/)
})

test('missing and malformed URLs fail when both environments are required', () => {
  assert.match(validateApiEnvironmentUrls('', 'http://api.example.test/api/v1', { requireBoth: true }).join(' '), /both required/)
  assert.match(validateApiEnvironmentUrls('https://api.example.test/v1', 'https://prod.example.test/api/v1').join(' '), /\/api\/v1/)
})
