import test from 'node:test'
import assert from 'node:assert/strict'
import { NAVIGATION_GROUPS, navigationBreadcrumb, visibleNavigationGroups } from '../src/lib/navigationGroups.js'

test('primary navigation matches the Flutter school admin destination order', () => {
  assert.deepEqual(NAVIGATION_GROUPS.map(group => group.label), [
    'Home', 'People', 'Academics', 'Tools', 'Settings',
  ])
  assert.deepEqual(NAVIGATION_GROUPS.map(group => group.icon), [
    'home', 'people', 'academics', 'tools', 'settings',
  ])
})

test('visible navigation applies role permissions and feature entitlements', () => {
  const nav = [
    [{}, 'Overview', 'overview'],
    [{}, 'Students', 'students'],
    [{}, 'Attendance', 'attendance'],
    [{}, 'Finance', 'finance'],
  ]
  const result = visibleNavigationGroups(nav, ['overview', 'students', 'attendance', 'finance'], {
    attendance: false,
  })
  assert.deepEqual(result.map(group => group.label), ['Home', 'People', 'Tools'])
  assert.deepEqual(result.flatMap(group => group.items.map(item => item[2])), [
    'overview', 'students', 'finance',
  ])
})

test('deep module breadcrumb links back to its primary section', () => {
  const nav = [
    [{}, 'Overview', 'overview'],
    [{}, 'People', 'people'],
    [{}, 'Students', 'students'],
    [{}, 'Attendance', 'attendance'],
  ]
  assert.deepEqual(navigationBreadcrumb(nav, 'students'), {
    section: 'People', currentLabel: 'Students', parentLabel: 'People', parentPage: 'people',
  })
  assert.deepEqual(navigationBreadcrumb(nav, 'attendance'), {
    section: 'Tools', currentLabel: 'Attendance', parentLabel: 'Tools', parentPage: null,
  })
})
