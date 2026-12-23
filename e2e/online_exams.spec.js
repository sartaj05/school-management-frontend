import {test,expect} from '@playwright/test'
test('student autosaves answers once and submits the same server attempt',async({page})=>{
  const now=Date.now(),questions=[{id:1,prompt:'Two plus two?',kind:'mcq',choices:['3','4'],points:2},{id:2,prompt:'Explain',kind:'text',choices:[],points:3}]
  let attempt={id:9,status:'in_progress',answers:{},revision:0,deadline:new Date(now+600000).toISOString()},saves=0
  const response=()=>({attempt,questions,server_time:new Date().toISOString()})
  await page.route('**/online-exams/options',r=>r.fulfill({json:{students:[{id:1,name:'Asha'}],classes:[]}}))
  await page.route('**/online-exams',r=>r.fulfill({json:{data:[{id:1,title:'Math quiz',status:'published',duration_minutes:10,starts_at:new Date(now-1000).toISOString(),ends_at:new Date(now+3600000).toISOString()}]}}))
  await page.route('**/online-exams/1/start',r=>r.fulfill({json:response()}))
  await page.route('**/online-exams/attempts/9',r=>{const data=r.request().postDataJSON();expect(data.revision).toBe(attempt.revision);saves++;attempt={...attempt,answers:data.answers,revision:attempt.revision+1,status:data.submit?'review_pending':'in_progress'};return r.fulfill({json:response()})})
  await page.goto('/e2e/workflow_features_harness.html?feature=exams&role=Student')
  await page.getByRole('button',{name:'Start or resume'}).click()
  await page.getByRole('radio',{name:'4',exact:true}).check()
  await page.getByLabel('Explain',{exact:true}).fill('Two pairs')
  await expect(page.getByRole('status')).toContainText('Answers saved')
  expect(saves).toBe(1)
  await page.getByRole('button',{name:'Submit exam',exact:true}).click()
  await page.getByRole('button',{name:'Submit',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Attempt #9 · review_pending'})).toBeVisible()
  expect(attempt.answers).toEqual({'1':1,'2':'Two pairs'})
  expect(saves).toBe(2)
})
