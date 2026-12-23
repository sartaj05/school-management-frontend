import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const schools = readFileSync(new URL('../src/components/SchoolDirectory.jsx', import.meta.url), 'utf8')
const admissions = readFileSync(new URL('../src/components/AdmissionManagement.jsx', import.meta.url), 'utf8')

test('school and admission pagers show the visible range, total, and page count', () => {
  assert.match(schools, /Showing \{pagination\.total \? \(pagination\.page - 1\) \* pageSize \+ 1 : 0\}–\{Math\.min\(pagination\.page \* pageSize, pagination\.total\)\} of \{pagination\.total\} schools/)
  assert.match(admissions, /Showing \{firstRecord\}–\{lastRecord\} of \{pageInfo\.total\} applications/)
  assert.match(admissions, /aria-label="Previous page"/)
  assert.match(admissions, /aria-label="Next page"/)
})
