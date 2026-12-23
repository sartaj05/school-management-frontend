import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../scripts/validate-render-api.mjs', import.meta.url))

function validate(url) {
  return spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { ...process.env, VITE_API_BASE_URL: url },
  })
}

test('Render API validation rejects placeholder and local hosts', () => {
  for (const url of [
    'https://api.example.com/api/v1',
    'https://api.invalid/api/v1',
    'https://localhost/api/v1',
    'https://your-api-host/api/v1',
    'https://demo-api.school-portal.net/api/v1',
  ]) assert.notEqual(validate(url).status, 0, `${url} must be rejected`)
})

test('Render API validation accepts a deployed HTTPS API host', () => {
  assert.equal(validate('https://api.school-portal.net/api/v1').status, 0)
})
