import {test,expect} from '@playwright/test'
test('generate a constrained preview and explicitly publish it',async({page})=>{
  let generated,published=0
  await page.route('**/timetable-builder/options',r=>r.fulfill({json:{classes:[{id:1,class_name:'1',section:'A'}],subjects:[{id:1,name:'Math'}],teachers:[{id:1,full_name:'Teacher One'}]}}))
  await page.route('**/timetable-builder/preview',r=>{generated=r.request().postDataJSON();return r.fulfill({json:{id:5,periods:[{class_id:1,subject_id:1,teacher_id:1,weekday:0,start_time:'08:00',end_time:'09:00',room:'A'}]}})})
  await page.route('**/timetable-builder/5/publish',r=>{published++;return r.fulfill({json:{message:'Published 1 timetable periods.'}})})
  await page.goto('/e2e/workflow_features_harness.html?feature=timetable')
  await page.getByText('Automatic timetable builder',{exact:true}).click()
  await page.getByRole('combobox',{name:'Class',exact:true}).selectOption('1');await page.getByRole('combobox',{name:'Subject',exact:true}).selectOption('1');await page.getByRole('combobox',{name:'Teacher',exact:true}).selectOption('1')
  await page.getByLabel('Room',{exact:true}).fill('A')
  await page.getByLabel('Maximum lessons per day').fill('3')
  await page.getByRole('button',{name:'Generate preview'}).click()
  await expect(page.getByRole('heading',{name:'Preview: 1 lessons'})).toBeVisible()
  expect(generated.teachers['1'].max_daily).toBe(3);expect(published).toBe(0)
  await page.getByRole('button',{name:'Publish preview'}).click()
  await page.getByRole('button',{name:'Publish',exact:true}).click()
  await expect(page.getByRole('status')).toContainText('Published 1')
  expect(published).toBe(1)
})
