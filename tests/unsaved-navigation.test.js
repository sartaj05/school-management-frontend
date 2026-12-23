import test from 'node:test'
import assert from 'node:assert/strict'
import { allowNavigation, hasUnsavedGuard, registerUnsavedGuard } from '../src/lib/unsavedChanges.js'

test('navigation is allowed when no form has registered unsaved changes', async () => {
  assert.equal(hasUnsavedGuard(), false)
  assert.equal(await allowNavigation(), true)
})

test('navigation guard blocks or permits leaving and unregisters on cleanup', async () => {
  let canLeave = false
  const unregister = registerUnsavedGuard(() => canLeave)
  assert.equal(hasUnsavedGuard(), true)
  assert.equal(await allowNavigation(), false)
  canLeave = true
  assert.equal(await allowNavigation(), true)
  unregister()
  assert.equal(hasUnsavedGuard(), false)
})
