import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const blueprint = readFileSync(new URL('../render.staging.yaml', import.meta.url), 'utf8')
const guide = readFileSync(new URL('../docs/STAGING_SETUP.md', import.meta.url), 'utf8')

test('staging static site is separate and tracks the staging branch', () => {
  assert.match(blueprint, new RegExp(`^ {4}name: eduflow-school-portal-staging$`, 'm'))
  assert.match(blueprint, new RegExp('^ {4}branch: sartaj$', 'm'))
  assert.match(blueprint, new RegExp('^ {4}runtime: static$', 'm'))
})

test('staging API base URL is required and manually supplied', () => {
  assert.match(blueprint, new RegExp('^ {6}- key: VITE_API_BASE_URL$', 'm'))
  assert.match(blueprint, new RegExp('^ {8}sync: false$', 'm'))
  assert.match(guide, /\/api\/v1/)
  assert.match(guide, /CORS_ORIGINS/)
})
