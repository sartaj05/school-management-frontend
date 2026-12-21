import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

test('student directory exposes loading, empty, failure, and retry states', () => {
  const react = fs.readFileSync('src/components/StudentDirectory.jsx', 'utf8')

  assert.match(react, /directory-loading/)
  assert.match(react, /No matching students/)
  assert.match(react, /role="alert"[\s\S]*Retry/)
  assert.match(react, /onClick=\{\(\) => loadDirectory\(page\)\}/)
})
