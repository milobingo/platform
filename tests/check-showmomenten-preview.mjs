// Uitvoeren naast de geïsoleerde ontwikkelversie. Alleen browserdata van deze nieuwe context.
import assert from 'node:assert/strict'
import {chromium,expect} from '@playwright/test'

const base='http://127.0.0.1:4174'
const browser=await chromium.launch()
const errors=[]
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}})
 await context.route('**/*',route=>{
   const url=new URL(route.request().url())
   if(url.origin===base||['blob:','data:'].includes(url.protocol))return route.continue()
   errors.push('Onverwachte netwerkverbinding')
   return route.abort()
 })
 context.setDefaultTimeout(7500)
 const open=async(path,width=1440,height=900)=>{
   const page=await context.newPage()
   page.on('pageerror',err=>errors.push(err.message))
   await page.setViewportSize({width,height})
   await page.goto(base+path)
   return page
 }
 const desk=await open('/#/showmomenten/loting/1')
 const output=await open('/uitzending',1280,720)
 const action=(page,name)=>page.getByRole('button',{name,exact:true})
 const tab=name=>desk.locator('.vx-desk nav').getByRole('link',{name,exact:true}).click()
 const camera=()=>action(desk,'Terug naar camera').click()
 const frame=desk.locator('.vx-frame')
 const aspect=async locator=>{
   await expect(locator).toBeVisible()
   const box=await locator.boundingBox()
   assert.ok(Math.abs(box.width*9/16-box.height)<0.25)
 }
 await aspect(frame)
 await tab('Chat op LED')
 const choices=desk.locator('.vx-chatlist button')
 for(let i=0;i<3;i++)await choices.nth(i).click()
 await expect(choices.nth(3)).toBeDisabled()
 await expect(frame.locator('.vx-bubble')).toHaveCount(3)
 await expect(output.locator('.vx-bubble')).toHaveCount(0)
 await action(desk,'Toon 3 op LED').click()
 await expect(output.locator('.vx-bubble')).toHaveCount(3)
 await choices.first().click()
 await expect(output.locator('.vx-bubble')).toHaveCount(2)
 await action(desk,'Wis LED').click()
 await expect(output.locator('.vx-bubble')).toHaveCount(0)
 console.log('LED-selectie, Preview en Program, terugtrekken en wissen in orde')
 await tab('Schermen')
 for(const name of ['Startscherm','Pauzescherm','Eindscherm']){
   await desk.locator('.vx-controls select').first().selectOption({label:name})
   const title=name+' test'
   await desk.getByLabel('Koptekst').fill(title)
   if(name!=='Eindscherm')await desk.getByLabel('Terugtelklok').selectOption({label:'1 min'})
   await expect(frame.locator('.vx-slate')).toContainText(title)
   await expect(output.locator('.vx-slate')).toHaveCount(0)
   await action(desk,'Bewaar en toon').click()
   await expect(output.locator('.vx-slate')).toContainText(title)
   await expect(output.locator('.vx-slate b')).toHaveCount(name==='Eindscherm'?0:1)
   await aspect(output.locator('.vx-led'))
   await camera()
   await expect(output.locator('.vx-led')).toHaveCount(0)
 }
 console.log('Drie schermen en klokken in orde')
 await tab('Prijzen')
 const png=await desk.evaluate(()=>{
   const c=document.createElement('canvas')
   c.width=120;c.height=60
   c.getContext('2d').fillRect(20,20,20,20)
   return c.toDataURL('image/png').split(',')[1]
 })
 const upload=buffer=>desk.locator('.vx-png input').setInputFiles({name:'proef.png',mimeType:'image/png',buffer})
 await upload(Buffer.from(png,'base64'))
 const preview=desk.locator('.vx-png img')
 await expect(preview).toBeVisible()
 const src=await preview.getAttribute('src')
 await expect(frame.locator('.vx-pack img')).toHaveAttribute('src',src)
 await action(desk,'Toon prijs in studio').click()
 await expect(output.locator('.vx-pack img')).toHaveAttribute('src',src)
 const values=await preview.evaluate(image=>{
   const c=document.createElement('canvas'),ctx=c.getContext('2d')
   ctx.drawImage(image,0,0)
   return [image.naturalWidth,image.naturalHeight,ctx.getImageData(0,0,1,1).data[3],ctx.getImageData(21,21,1,1).data[3]]
 })
 assert.deepEqual(values,[120,60,0,255])
 for(const bytes of [Buffer.from('ongeldig'),Buffer.alloc(3*1024*1024+1)]){
   await upload(bytes)
   await expect(desk.locator('.vx-png [role=alert]')).toBeVisible()
   await expect(preview).toHaveAttribute('src',src)
 }
 await desk.locator('.vx-png button').click()
 await expect(preview).toHaveCount(0)
 await expect(output.locator('.vx-pack img')).toHaveAttribute('src',src)
 await camera()
 console.log('PNG, transparantie, foutafhandeling en verwijderen in orde')
 await desk.setViewportSize({width:390,height:844})
 await desk.goto(base+'/#/prizes')
 await expect(desk.locator('.mf-prize-row').first()).toBeVisible()
 await action(desk,'Prijs toevoegen').first().click()
 const third='Feestprijs voor de derde trekking'
 await desk.getByLabel('Prijsnaam').fill(third)
 await upload(Buffer.from(png,'base64'))
 await expect(preview).toBeVisible()
 await action(desk,'Prijs toepassen').click()
 const card=desk.locator('.mf-prize-row').filter({hasText:third})
 await expect(card.locator('img')).toBeVisible()
 await desk.reload()
 await expect(card.locator('img')).toBeVisible()
 await card.getByRole('button',{name:'In beeld'}).click()
 await expect(frame.locator('.vx-pack img')).toBeVisible()
 await desk.setViewportSize({width:1440,height:900})
 console.log('Nieuwe prijs in mobiele backoffice opgeslagen en na herladen beschikbaar voor de derde trekking')
 const callers=new Set()
 for(const round of [1,2,3]){
   await desk.goto(base+'/#/showmomenten/loting/'+round)
   const mirror=round===1?await open('/#/showmomenten/loting/1'):null
   if(mirror){
     const requests=[desk,mirror].map(page=>action(page,'Bel een deelnemer'))
     await Promise.all(requests.map(button=>expect(button).toBeEnabled()))
     await Promise.all(requests.map(button=>button.evaluate(el=>el.click())))
     for(const page of [desk,mirror])await expect(page.locator('.vx-log>div')).toHaveCount(1)
   }else{
     await action(desk,'Bel een deelnemer').click()
   }
   await expect(desk.locator('.vx-contact div b')).toBeVisible()
   const caller=await desk.locator('.vx-contact div b').innerText()
   assert.ok(!callers.has(caller))
   callers.add(caller)
   const link=await desk.locator('.vx-actions a[href^="/spelen"]').getAttribute('href')
   const phone=await open(link,390,844)
   await action(phone,'Opnemen').click()
   await expect(phone.locator('.vx-red')).toBeDisabled()
   await action(desk,'Rode knop vrijgeven').click()
   await expect(action(phone,'Druk hier!')).toBeEnabled()
   if(round===1){
     const other=await open(link,390,844)
     await expect(other.locator('.vx-led')).toBeVisible()
     await expect(other.locator('.vx-red')).toHaveCount(0)
     await other.close()
     await phone.reload()
     await expect(action(phone,'Druk hier!')).toBeEnabled()
   }
   if(round===1)await action(phone,'Druk hier!').evaluate(button=>{button.click();button.click()})
   else await action(phone,'Druk hier!').click()
   await expect(phone.locator('.vx-invite')).toContainText('Je hebt gedrukt')
   await expect(output.locator('.v4lt')).toHaveAttribute('data-effect',['vuurwerk','machine','geluksvuur'][round-1])
   if(round===1)await desk.reload()
   await expect(desk.locator('.vx-result')).toBeVisible({timeout:20000})
   if(mirror){
     await expect(mirror.locator('.vx-result')).toHaveText(await desk.locator('.vx-result').textContent())
     await mirror.close()
   }
   if(round===3)await expect(desk.locator('.vx-result')).toContainText(third)
   const ticket=(await desk.locator('.vx-result').innerText()).match(/Lot (\d{4})/)[1]
   for(const p of [output,phone])await expect(p.locator('.v4lt-readout')).toContainText(ticket)
   await action(desk,'Toon uitslag opnieuw').click()
   await expect(output.locator('.v4lt-readout')).toContainText(ticket)
   await action(desk,'Verder met de show').click()
   await expect(output.locator('.vx-led')).toHaveCount(0)
   await phone.close()
   console.log('Trekking '+round+', oproep, druk en dezelfde uitslag op regie, mobiel en uitzending in orde')
 }
 assert.equal(callers.size,3)
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
}
