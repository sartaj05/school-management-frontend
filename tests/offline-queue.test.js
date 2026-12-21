import test from 'node:test'
import assert from 'node:assert/strict'
import { submitDraft, savedDrafts, keepDraftForEditing } from '../src/lib/offlineDrafts.js'

function storage() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  }
}

function signedIn() {
  globalThis.sessionStorage = storage()
  globalThis.localStorage = storage()
  const claims = btoa(JSON.stringify({ schema_context: 'school_a', sub: '17' }))
  sessionStorage.setItem('school_access_token', `header.${claims}.signature`)
  globalThis.window = { dispatchEvent() {} }
}

test('offline submission retry reuses its operation ID after an uncertain result', async () => {
  signedIn()
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    if (requests.length === 1) return Response.json({ message: 'Temporarily unavailable' }, { status: 503 })
    return Response.json({ success: true })
  }

  const first = await submitDraft('assignment-9', '/portal/assignments/9/submission', { content: 'Answer' })
  assert.equal(first.queued, true)
  const operationId = savedDrafts()['assignment-9'].operationId
  const second = await submitDraft('assignment-9', '/portal/assignments/9/submission', { content: 'Answer' })

  assert.equal(second.success, true)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].options.headers['X-Client-Operation-Id'], operationId)
  assert.equal(requests[1].options.headers['X-Client-Operation-Id'], operationId)
  assert.deepEqual(savedDrafts(), {})
})

test('rejected offline submission is blocked for review before editing', async () => {
  signedIn()
  globalThis.fetch = async () => Response.json({ message: 'Submission changed on the server.' }, { status: 409 })

  await assert.rejects(
    submitDraft('assignment-10', '/portal/assignments/10/submission', { content: 'Old answer' }),
    error => error.status === 409,
  )
  assert.equal(savedDrafts()['assignment-10'].blocked, true)
  keepDraftForEditing('assignment-10')
  assert.deepEqual(savedDrafts()['assignment-10'], { content: 'Old answer' })
})
