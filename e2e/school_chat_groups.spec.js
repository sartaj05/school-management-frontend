import { expect, test } from '@playwright/test'

test('group owner creates a tenant chat and manages its members', async ({ page }) => {
  let created = false
  let members = [
    { id: 1, name: 'School Admin', role: 'School Admin', member_role: 'owner' },
    { id: 2, name: 'Teacher One', role: 'Teacher', member_role: 'member' },
  ]
  await page.route('**/messages/direct/conversations?*', route => route.fulfill({ json: {
    success: true,
    data: created ? [{ id: 41, kind: 'group', partner_name: 'Class 1 updates', partner_role: 'Group', member_count: members.length, unread_count: 0 }] : [],
  } }))
  await page.route('**/messages/direct/contacts?*', route => route.fulfill({ json: {
    success: true,
    data: [
      { id: 2, name: 'Teacher One', role: 'Teacher' },
      { id: 3, name: 'Parent Two', role: 'Parent' },
    ],
  } }))
  await page.route('**/messages/groups', async route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ title: 'Class 1 updates', member_user_ids: [2] })
    created = true
    await route.fulfill({ status: 201, json: { success: true, conversation_id: 41 } })
  })
  await page.route('**/messages/direct/conversations/41', route => route.fulfill({ json: {
    success: true,
    conversation: { id: 41, kind: 'group', title: 'Class 1 updates', partner_name: 'Class 1 updates', partner_role: 'Group', member_role: 'owner', members },
    data: [],
  } }))
  await page.route('**/documents/files', async route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().headers()['content-type']).toContain('multipart/form-data')
    await route.fulfill({ status: 201, json: { success: true, file: { id: 88, original_filename: 'class-note.pdf' } } })
  })
  await page.route('**/messages/direct/conversations/41/messages', async route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ body: 'Please review', attachment_file_id: 88 })
    await route.fulfill({ status: 201, json: { success: true, message_id: 52 } })
  })
  await page.route('**/messages/groups/41/members', async route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ member_user_ids: [3] })
    members = [...members, { id: 3, name: 'Parent Two', role: 'Parent', member_role: 'member' }]
    await route.fulfill({ json: { success: true } })
  })
  await page.route('**/messages/groups/41/members/2', async route => {
    expect(route.request().method()).toBe('DELETE')
    members = members.filter(member => member.id !== 2)
    await route.fulfill({ json: { success: true } })
  })

  await page.goto('/e2e/workflow_features_harness.html?feature=chat')
  await page.getByRole('button', { name: 'Create a group chat' }).click()
  await page.getByLabel('Group name').fill('Class 1 updates')
  await page.getByRole('checkbox', { name: /Teacher One/ }).check()
  await page.getByRole('button', { name: 'Create group (2)' }).click()
  await expect(page.getByText('Class 1 updates', { exact: true }).first()).toBeVisible()
  await page.getByLabel('Attach a photo or PDF').setInputFiles({
    name: 'class-note.pdf',
    mimeType: 'application/pdf',
    buffer: Uint8Array.from([37, 80, 68, 70, 45, 49, 46, 55, 32, 116, 101, 115, 116]),
  })
  await page.getByRole('textbox', { name: 'Write a message' }).fill('Please review')
  await page.getByRole('button', { name: 'Send message' }).click()
  await page.getByRole('button', { name: 'Members' }).click()
  await expect(page.getByRole('heading', { name: 'Manage group members' })).toBeVisible()
  await page.getByRole('checkbox', { name: /Parent Two/ }).check()
  await page.getByRole('button', { name: 'Add selected members' }).click()
  await expect(page.getByText('Parent Two')).toBeVisible()
  await page.getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText('Teacher One')).toHaveCount(0)
})
