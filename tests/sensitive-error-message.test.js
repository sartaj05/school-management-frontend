import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../src/lib/api.js'

test('client error messages redact credentials and signed URL queries', async () => {
  const originals = { fetch: globalThis.fetch, sessionStorage: globalThis.sessionStorage }
  globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  globalThis.fetch = async () => Response.json({
    success: false,
    message: 'Request failed Authorization=Bearer private-token password=demoPass https://files.example.test/private?signature=private-signature',
  }, { status: 400 })

  try {
    await assert.rejects(api('/documents/files'), error => {
      assert.equal(error.status, 400)
      assert.doesNotMatch(error.message, /private-token|demoPass|private-signature/)
      assert.match(error.message, /\[redacted\]/)
      assert.match(error.message, /\[redacted query\]/)
      return true
    })
  } finally {
    globalThis.fetch = originals.fetch
    globalThis.sessionStorage = originals.sessionStorage
  }
})
