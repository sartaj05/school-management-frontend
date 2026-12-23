import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ErrorState from '../src/components/ErrorState.js'

test('error state identifies the problem and keeps the retry action explicit', () => {
  const html = renderToStaticMarkup(createElement(ErrorState, {
    title: 'Could not load this page',
    message: 'The connection was interrupted.',
    retryLabel: 'Try again',
    onRetry: () => {},
  }))
  assert.match(html, /role="alert"/)
  assert.match(html, /connection was interrupted/)
  assert.match(html, /Try again/)
})
