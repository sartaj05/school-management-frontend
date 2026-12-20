import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'

test('portal recording list and playback carry the selected student scope and auth token', async () => {
  const original = { fetch: globalThis.fetch, sessionStorage: globalThis.sessionStorage }
  const requests = []
  const store = new Map([['school_access_token', 'parent-access-token']])
  globalThis.sessionStorage = {
    getItem: key => store.get(key) || null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  }
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    return String(url).includes('/stream')
      ? new Response('private classroom recording', { status: 200, headers: { 'Content-Type': 'video/webm' } })
      : Response.json({ success: true, student: { id: 31 }, data: [{ recording_id: 55, download_allowed: false }] })
  }
  const source = readFileSync(new URL('../src/lib/api.js', import.meta.url), 'utf8')
    .replaceAll('import.meta.env.VITE_API_BASE_URL', "''")
  try {
    const { schoolApi } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}#${Math.random()}`)
    const listing = await schoolApi.portalSmartClassroom(31)
    const video = await schoolApi.portalSmartClassroomStream(55, 31)
    assert.equal(listing.data[0].recording_id, 55)
    assert.equal(await video.text(), 'private classroom recording')
    assert.equal(requests[0].url, '/api/v1/portal/smart-classroom?student_id=31')
    assert.equal(requests[1].url, '/api/v1/portal/smart-classroom/recordings/55/stream?student_id=31')
    assert.equal(requests[0].options.headers.Authorization, 'Bearer parent-access-token')
    assert.equal(requests[1].options.headers.Authorization, 'Bearer parent-access-token')
  } finally {
    Object.assign(globalThis, original)
  }
})
