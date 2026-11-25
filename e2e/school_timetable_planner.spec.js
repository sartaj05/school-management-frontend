import { test, expect } from '@playwright/test'

const configuration = {
  slots: [{ weekday: 0, start_time: '09:00', end_time: '10:00' }, { weekday: 1, start_time: '11:00', end_time: '12:00' }],
  requirements: [{ class_id: 1, subject_id: 1, teacher_id: 1, room: 'School Lab', periods: 1 }],
  teachers: {}, replace_existing: true,
}
async function options(page) {
  await page.route('**/timetable-builder/options', route => route.fulfill({ json: { classes: [{ id: 1, class_name: '10', section: 'A' }], subjects: [{ id: 1, name: 'Math' }], teachers: [{ id: 1, full_name: 'Teacher One' }] } }))
  await page.route('**/school-timetables/exam-schedule', route => route.fulfill({ json: { periods: [] } }))
}

test('school suggestion is prefilled, minor edits require validation, and reviewed rows publish', async ({ page }) => {
  await options(page)
  const saved = { id: 3, name: 'Our school mornings', configuration }
  await page.route('**/school-timetables/suggestion?kind=weekly', r => r.fulfill({ json: { source: 'saved_format', name: saved.name, configuration, templates: [saved] } }))
  let generated, edited, published = 0
  const row = { ...configuration.requirements[0], ...configuration.slots[0] }
  await page.route('**/school-timetables/preview', r => { generated = r.request().postDataJSON(); return r.fulfill({ json: { id: 5, revision: 1, periods: [row], replace_count: 1 } }) })
  await page.route('**/school-timetables/plans/5', r => { edited = r.request().postDataJSON(); return r.fulfill({ json: { id: 5, revision: 2, periods: edited.periods, message: 'Preview changes validated and saved.' } }) })
  await page.route('**/school-timetables/plans/5/publish', r => { expect(r.request().postDataJSON().revision).toBe(2); published++; return r.fulfill({ json: { message: 'Published 1 periods. This school format is saved for next time.' } }) })
  await page.goto('/e2e/workflow_features_harness.html?feature=planner')
  await expect(page.getByLabel('Timetable / format name')).toHaveValue('Our school mornings')
  await expect(page.getByLabel('Room 1', { exact: true })).toHaveValue('School Lab')
  await page.getByRole('button', { name: 'Suggest timetable', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Review suggested timetable' })).toBeVisible()
  expect(generated.configuration.replace_existing).toBe(true)
  await page.getByLabel('Preview slot 1').selectOption('1')
  await page.getByLabel('Preview room 1').fill('Library')
  await expect(page.getByRole('button', { name: 'Publish reviewed timetable' })).toBeDisabled()
  await page.getByRole('button', { name: 'Validate preview changes' }).click()
  await expect(page.getByRole('button', { name: 'Publish reviewed timetable' })).toBeEnabled()
  expect(edited.periods[0]).toMatchObject({ weekday: 1, room: 'Library', start_time: '11:00' })
  await page.getByRole('button', { name: 'Publish reviewed timetable' }).click()
  await expect(page.getByText(/1 existing periods will be archived/)).toBeVisible()
  expect(published).toBe(0)
  await page.getByRole('button', { name: 'Publish timetable', exact: true }).click()
  await expect(page.getByText(/Published 1 periods/)).toBeVisible()
  expect(published).toBe(1)
})

test('exam formats move to a new cycle and stale previews display an actionable error', async ({ page }) => {
  await options(page)
  const examConfig = { ...configuration, slots: [{ day_offset: 0, start_time: '10:00', end_time: '12:00' }, { day_offset: 7, start_time: '10:00', end_time: '12:00' }] }
  await page.route('**/school-timetables/suggestion?kind=*', r => r.fulfill({ json: r.request().url().endsWith('weekly') ? { source: 'first_setup', name: '', configuration: null, templates: [] } : { source: 'saved_format', name: 'College finals', configuration: examConfig, templates: [] } }))
  let submitted
  await page.route('**/school-timetables/preview', r => { submitted = r.request().postDataJSON(); return r.fulfill({ json: { id: 8, revision: 1, replace_count: 0, periods: [{ ...configuration.requirements[0], session_date: '2027-02-01', start_time: '10:00', end_time: '12:00' }] } }) })
  await page.route('**/school-timetables/plans/8', r => r.fulfill({ status: 409, json: { success: false, message: 'The timetable changed. Generate a fresh preview.' } }))
  await page.goto('/e2e/workflow_features_harness.html?feature=planner')
  await expect(page.getByLabel('Timetable type')).toBeEnabled()
  await page.getByLabel('Timetable type').selectOption('exam')
  await expect(page.getByLabel('Timetable / format name')).toHaveValue('College finals')
  await page.getByLabel('Exam cycle start date').fill('2027-02-01')
  await expect(page.getByText('Day 8 (2027-02-08) 10:00–12:00', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Suggest timetable', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Review suggested timetable' })).toBeVisible()
  expect(submitted.configuration.base_date).toBe('2027-02-01')
  await page.getByLabel('Preview slot 1').selectOption('1')
  await page.getByRole('button', { name: 'Validate preview changes' }).click()
  await expect(page.getByRole('alert')).toContainText('Generate a fresh preview')
  await expect(page.getByRole('button', { name: 'Publish reviewed timetable' })).toBeDisabled()
})

test('a new school sets its own slots and saves a reusable format', async ({ page }) => {
  await options(page)
  await page.route('**/school-timetables/suggestion?kind=weekly', r => r.fulfill({ json: { source: 'first_setup', name: '', configuration: null, templates: [] } }))
  let saved
  await page.route('**/school-timetables/templates', r => { saved = r.request().postDataJSON(); return r.fulfill({ json: { id: 1, message: 'School format saved.' } }) })
  await page.goto('/e2e/workflow_features_harness.html?feature=planner')
  await expect(page.getByLabel('Timetable / format name')).toBeEnabled()
  await page.getByLabel('Timetable / format name').fill('Saturday practicals')
  await page.getByRole('combobox', { name: 'Class 1', exact: true }).selectOption('1')
  await page.getByRole('combobox', { name: 'Subject 1', exact: true }).selectOption('1')
  await page.getByRole('combobox', { name: 'Teacher 1', exact: true }).selectOption('1')
  await page.getByLabel('Slot day').selectOption('5')
  await page.getByLabel('Slot start').fill('13:30'); await page.getByLabel('Slot end').fill('15:00')
  await page.getByRole('button', { name: 'Add school slot' }).click()
  await page.getByRole('button', { name: 'Save school format', exact: true }).click()
  await expect(page.getByText('School format saved.', { exact: true })).toBeVisible()
  expect(saved.configuration.slots).toEqual([{ weekday: 5, start_time: '13:30', end_time: '15:00' }])
  expect(saved.configuration.replace_existing).toBe(false)
})
