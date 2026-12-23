import {test,expect} from '@playwright/test'
test('parent retries a lost response with the original request reference',async({page})=>{
  const received=[]
  await page.route('**/service-requests?page=*',r=>r.fulfill({json:{data:[],students:[{id:1,name:'Asha'}],staff:[],categories:['certificate'],has_more:false}}))
  await page.route('**/service-requests',r=>{received.push(r.request().postDataJSON());return received.length===1?r.abort('internetdisconnected'):r.fulfill({json:{id:8,message:'Request already received.'}})})
  await page.route('**/service-requests/8',r=>r.fulfill({json:{request:{id:8,subject:'Study certificate',description:'Needed for transfer',status:'open',revision:0},history:[]}}))
  await page.goto('/e2e/workflow_features_harness.html?feature=requests&role=Parent')
  await page.getByText('New request',{exact:true}).click()
  await page.getByRole('combobox',{name:'Student',exact:true}).selectOption('1')
  await page.getByLabel('Subject',{exact:true}).fill('Study certificate')
  await page.getByLabel('Description',{exact:true}).fill('Needed for transfer')
  await page.getByRole('button',{name:'Submit request',exact:true}).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Subject',{exact:true})).toBeDisabled()
  await page.getByRole('button',{name:'Retry same request'}).click()
  await expect(page.getByRole('status')).toContainText('Request already received')
  expect(received).toHaveLength(2);expect(received[1]).toEqual(received[0]);expect(received[0].client_key).toBeTruthy()
})
