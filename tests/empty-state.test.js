import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { UsersRound } from 'lucide-react'
import EmptyState from '../src/components/EmptyState.js'

test('empty list state explains what happened and offers its next action', () => {
  const html = renderToStaticMarkup(createElement(EmptyState, {
    Icon: UsersRound,
    title: 'No users found',
    message: 'There are no records here yet.',
    actionLabel: 'Refresh list',
    onAction: () => {},
  }))
  assert.match(html, /role="status"/)
  assert.match(html, /No users found/)
  assert.match(html, /Refresh list/)
})
