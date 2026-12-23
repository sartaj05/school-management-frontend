import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'

function loadApiSource() {
  return readFileSync(new URL('../src/lib/api.js', import.meta.url), 'utf8')
    .replaceAll('import.meta.env.VITE_API_BASE_URL', "''")
}

test('private file download opens the fresh signed URL without fetching the object through the API', async () => {
  const originals = { fetch: globalThis.fetch, sessionStorage: globalThis.sessionStorage, document: globalThis.document, window: globalThis.window }
  const store = new Map([['school_access_token', 'test-token']])
  const requests = []
  const links = []
  globalThis.sessionStorage = { getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) }
  globalThis.window = { location: { origin: 'https://school.example' } }
  globalThis.document = {
    body: { appendChild() {} },
    createElement: () => { const link = { click() { links.push({ href: this.href, target: this.target, rel: this.rel, download: this.download }) }, remove() {} }; return link },
  }
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    return Response.json({ success: true, url: 'https://private-bucket.example/object?signature=secret', expires_in: 300 })
  }

  try {
    const { downloadApi } = await import(`data:text/javascript;base64,${Buffer.from(loadApiSource()).toString('base64')}`)
    await downloadApi('/documents/files/42', 'report.pdf')
    assert.equal(requests.length, 1)
    assert.match(requests[0].url, /\/documents\/files\/42\/download-url$/)
    assert.equal(links[0].href, 'https://private-bucket.example/object?signature=secret')
    assert.equal(links[0].target, '_blank')
    assert.equal(links[0].rel, 'noopener noreferrer')
    assert.equal(links[0].download, 'report.pdf')
  } finally {
    Object.assign(globalThis, originals)
  }
})

test('private file download falls back to authenticated streaming for local storage', async () => {
  const originals = { fetch: globalThis.fetch, sessionStorage: globalThis.sessionStorage, document: globalThis.document, window: globalThis.window }
  const originalCreate = URL.createObjectURL
  const originalRevoke = URL.revokeObjectURL
  const store = new Map([['school_access_token', 'test-token']])
  const requests = []
  let blobClicks = 0
  globalThis.sessionStorage = { getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) }
  globalThis.window = { location: { origin: 'https://school.example' } }
  globalThis.document = {
    body: { appendChild() {} },
    createElement: () => ({ click() { blobClicks += 1 }, remove() {} }),
  }
  URL.createObjectURL = () => 'blob:test-download'
  URL.revokeObjectURL = () => {}
  globalThis.fetch = async url => {
    requests.push(url)
    if (url.endsWith('/download-url')) return Response.json({ success: false, message: 'Signed download URLs require STORAGE_BACKEND=s3.' }, { status: 409 })
    return new Response('file contents')
  }

  try {
    const { downloadApi } = await import(`data:text/javascript;base64,${Buffer.from(loadApiSource()).toString('base64')}`)
    await downloadApi('/documents/files/9', 'local.txt')
    assert.equal(requests.length, 2)
    assert.match(requests[0], /\/documents\/files\/9\/download-url$/)
    assert.match(requests[1], /\/documents\/files\/9$/)
    assert.equal(blobClicks, 1)
  } finally {
    Object.assign(globalThis, originals)
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
  }
})

test('each private file download requests a new non-cached URL', async () => {
  const originals = { fetch: globalThis.fetch, sessionStorage: globalThis.sessionStorage, document: globalThis.document, window: globalThis.window }
  const store = new Map([['school_access_token', 'test-token']])
  const requests = []
  const downloaded = []
  let issued = 0
  globalThis.sessionStorage = { getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) }
  globalThis.window = { location: { origin: 'https://school.example' } }
  globalThis.document = {
    body: { appendChild() {} },
    createElement: () => ({ click() { downloaded.push(this.href) }, remove() {} }),
  }
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    issued += 1
    return Response.json({ success: true, url: `https://bucket.test/file-${issued}`, expires_in: 300 })
  }

  try {
    const { downloadApi } = await import(`data:text/javascript;base64,${Buffer.from(loadApiSource()).toString('base64')}`)
    await downloadApi('/documents/files/42', 'report.pdf')
    await downloadApi('/documents/files/42', 'report.pdf')
    assert.equal(requests.length, 2)
    assert.ok(requests.every(request => request.options.cache === 'no-store'))
    assert.deepEqual(downloaded, ['https://bucket.test/file-1', 'https://bucket.test/file-2'])
  } finally {
    Object.assign(globalThis, originals)
  }
})
