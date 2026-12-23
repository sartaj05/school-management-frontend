import {test,expect} from '@playwright/test'
test('administrator restricts collection without changing staff role',async({page})=>{
  let saved
  await page.route('**/staff-permissions',r=>r.fulfill({json:{actions:{'fees.collect':'Collect or verify fees'},users:[{id:5,name:'Accounts One',role:'Accounts Staff'}]}}))
  await page.route('**/staff-permissions/5',r=>{if(r.request().method()==='PUT'){saved=r.request().postDataJSON();return r.fulfill({json:{message:'Permissions saved'}})}return r.fulfill({json:{overrides:{},history:[]}})})
  await page.goto('/e2e/workflow_features_harness.html?feature=permissions')
  await page.getByLabel('Staff account').selectOption('5')
  await page.getByLabel('Collect or verify fees').uncheck()
  await page.getByLabel('Reason for change').fill('Read-only duties')
  await page.getByRole('button',{name:'Save permissions'}).click()
  await expect(page.getByRole('status')).toContainText('Permissions saved')
  expect(saved).toEqual({permissions:{'fees.collect':false},reason:'Read-only duties'})
})
