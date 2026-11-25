import {test,expect} from '@playwright/test'
test('school checkout requires a code and identity confirmation',async({page})=>{
  let checkout
  const now=Date.now()
  await page.route('**/pickup',r=>r.fulfill({json:{students:[{id:1,name:'Asha'}],people:[{id:1,name:'Aunt',relationship:'Aunt',phone:'9876543210',status:'approved',student_id:1}],passes:[{id:1,student_id:1,pickup_name:'Aunt',reason:'Appointment',display_status:'approved',valid_from:new Date(now-1000).toISOString(),valid_until:new Date(now+3600000).toISOString()}]}}))
  await page.route('**/pickup/passes/1/checkout',r=>{checkout=r.request().postDataJSON();return r.fulfill({json:{message:'Student checkout recorded.'}})})
  await page.goto('/e2e/workflow_features_harness.html?feature=pickup')
  await page.getByRole('button',{name:'Record checkout'}).click()
  await page.getByLabel('Pass code').fill('ABC123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button',{name:'Confirm checkout'}).click()
  await page.getByRole('button',{name:'Confirm',exact:true}).click()
  await expect(page.getByRole('status')).toContainText('Student checkout recorded')
  expect(checkout).toEqual({code:'ABC123',identity_checked:true})
})
