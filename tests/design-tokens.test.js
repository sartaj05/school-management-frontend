import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const dashboardCss = readFileSync(new URL('../src/dashboard-design.css', import.meta.url), 'utf8')

test('dashboard design tokens match the Flutter app palette and control scale', () => {
  for (const token of [
    '--blue: #6d57b5',
    '--deep: #4c3a8a',
    '--ink: #30294a',
    '--line: #e7e2f0',
    '--radius-control: 12px',
    '--radius-card: 18px',
  ]) {
    assert.ok(dashboardCss.includes(token), `missing shared design token ${token}`)
  }
})
