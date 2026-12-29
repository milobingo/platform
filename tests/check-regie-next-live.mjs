// Bundle the ordinary StudioEntry without any rehearsal adapter. Playwright
// fulfills all requests from the test fixture, and never opens a live server.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium,expect} from '@playwright/test'
import {activateBlock,makeGame} from '../server/bingo-model.js'
import {BingoStore} from '../server/bingo-store.js'
import {handleBingo} from '../server/bingo.js'
import {CHARACTERS} from '../server/characters.js'
import {createSqliteDatabase} from '../server/node-storage.js'

const origin='http://127.0.0.1:4175'
const host='fixture-regie'
const show=title=>makeGame({title,brandId:'vlampie',date:'2027-12-31T14:00',timeZone:'Europe/Amsterdam'},host,origin)
const game=show('Lokale regieproef'),second=show('Tweede regieproef')
const moments=id=>'/api/bingo/games/'+id+'/moments'
const {outputFiles}=await build({
  bundle:true,minify:true,write:false,format:'esm',target:'es2022',platform:'browser',jsx:'automatic',outdir:'out',
  external:['/assets/*'],define:{'process.env.NODE_ENV':'"production"'},
  stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`
    import {createRoot} from 'react-dom/client'
    import './app/globals.css'
    import Studio from './components/StudioEntry.jsx'
    createRoot(document.getElementById('root')).render(<Studio/>)
  `}
})
const browser=await chromium.launch()
const db=createSqliteDatabase(':memory:')
try{
 const store=new BingoStore(db)
 const shows=[game,second]
 for(const item of shows){
   await store.create(item)
   delete item.state.deck
 }
 const page=await browser.newPage({locale:'nl-NL',viewport:{width:1440,height:900},reducedMotion:'reduce'})
 const issues=[],mutations=[]
 page.on('pageerror',error=>issues.push(error.message))
 await page.routeWebSocket('**/*',ws=>ws.close())
 await page.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url()),path=url.pathname
   if(url.origin!==origin){issues.push('External resource');return route.abort()}
   const file=outputFiles.find(item=>item.path.endsWith(path))
   if(file)return route.fulfill({body:Buffer.from(file.contents),contentType:path.endsWith('css')?'text/css':'text/javascript'})
   if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="nl" data-workspace="react-sterrenplein"><head><link rel="stylesheet" href="/stdin.css"></head><body><div id="root"></div><script type="module" src="/stdin.js"></script></body></html>'})
   if(path.startsWith('/assets/')&&!path.includes('..'))return route.fulfill({path:'public'+path}).catch(()=>route.abort())
   if(path.startsWith('/api/studio-3d'))issues.push('Unexpected 3D request')
   if(request.method()!=='GET')mutations.push(path)
   if(shows.some(item=>path===moments(item.id))){
     const response=await handleBingo(new Request(request.url(),{
       method:request.method(),headers:request.headers(),body:request.postDataBuffer()
     }),{DB:db,AUTH_IDENTITY:{user:host,admin:true}})
     const result=await response.json()
     if(!response.ok)issues.push([path,response.status,result.error])
     return route.fulfill({status:response.status,json:result})
   }
   const data={
    '/api/auth/session':{role:'regie',authenticated:true,localAvailable:false},
    '/api/characters':{characters:[CHARACTERS.vlampie],revision:0},
    '/api/bingo/games':{games:shows.map(({id,title,status,brandId})=>({id,title,status,brandId}))},
    ['/api/bingo/games/'+game.id]:{game:{...game,serverTime:Date.now()}},
    ['/api/bingo/games/'+second.id]:{game:{...second,serverTime:Date.now()}},
    '/api/openai/status':{configured:false},
    '/api/bingo/orders':{orders:[],shows:[]},
    '/api/live-calls':{call:null,serverTime:Date.now()},
    '/api/output':{state:null,serverTime:Date.now()}
   }[path]
   return route.fulfill(data?{json:data}:{status:404,json:{error:{message:'Niet beschikbaar'}}})
 })
 page.setDefaultTimeout(15000)
 await page.goto(origin+'/#/live/'+game.id)
 const desk=page.locator('.rn-connected')
 await expect(desk).toBeVisible()
 await expect(desk.locator('.rn-monitors canvas')).toHaveCount(2)
 await expect(desk).not.toContainText(/Simulatie|Milo|Sterrenplein/)
 await expect(desk.locator('.rn-transport').getByRole('button',{name:'START BINGO',exact:true})).toBeDisabled()
 await expect(desk.getByRole('button',{name:'Start bingoronde'})).toBeDisabled()
 const program=desk.locator('.rn-monitors .rn-program .rn-monitorhead')
 await expect(program).toContainText('Totaal')
 await desk.locator('.rn-shot').nth(3).click()
 await expect(program).toContainText('Totaal')
 await expect(desk.locator('.rn-monitors .rn-preview .rn-monitorhead')).toContainText('Molen')
 await desk.getByRole('button',{name:/TAKE/}).click()
 await expect(program).toContainText('Molen')
 for(const width of [1440,768,390,320]){
   await page.setViewportSize({width,height:844})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 }
 await desk.getByRole('button',{name:'Alle functies'}).click()
 await expect(page.locator('.rd-workspace')).toBeVisible()
 await page.getByRole('button',{name:'Terug naar de regiestudio'}).click()
 await expect(desk).toBeVisible()
 await page.setViewportSize({width:1440,height:900})
 // Choose the non-default show and send a real screen through the studio API.
 const readMoment=id=>page.waitForResponse(r=>r.url()===origin+moments(id)&&r.request().method()==='GET'&&r.ok())
 await Promise.all([readMoment(second.id),page.goto(origin+'/#/live/'+second.id)])
 await expect(desk).toBeVisible()
 await page.goto(origin+'/#/showmomenten/schermen')
 await expect(page.locator('.vx-over')).toContainText(second.title)
 const title='Welkom bij show twee'
 await page.getByLabel('Koptekst').fill(title)
 await expect(page.locator('.vx-screen footer')).toContainText('Studiocamera')
 await page.getByRole('button',{name:'Bewaar en toon'}).click()
 await expect(page.locator('.vx-screen footer')).toContainText('Startscherm')
 const saved=(await store.game(second.id)).data.showMoments
 assert.equal(saved.display.screen,'start')
 assert.equal(saved.display.title,title)
 assert.equal(saved.screens.start.title,title)
 assert.equal((await store.game(game.id)).data.showMoments?.display??null,null)
 const slate=desk.locator('.rn-monitors .rn-program .vx-start strong')
 await page.goto(origin+'/#/live/'+second.id)
 await expect(slate).toHaveText(title)
 await Promise.all([readMoment(second.id),page.reload()])
 await expect(slate).toBeVisible()
 await expect(slate).toHaveText(title)
 await expect(desk.locator('.rn-preview .vx-led')).toHaveCount(0)
 await Promise.all([readMoment(game.id),page.goto(origin+'/#/live/'+game.id)])
 await expect(desk).toBeVisible()
 await expect(desk.locator('.rn-program .vx-led')).toHaveCount(0)
 console.log('Startscherm via de echte showmomenten-API na herladen alleen in Program van de gekozen show')
 game.status='running'
 activateBlock(game,game.plan.blocks.findIndex(b=>b.type==='round'))
 delete game.state.deck
 game.state.control={id:'another-studio',until:Date.now()+60000}
 await page.reload()
 await expect(desk.locator('.rn-live-status')).toContainText('Ander regievenster actief')
 await expect(desk.getByRole('button',{name:/TAKE/})).toBeDisabled()
 await expect(desk.getByRole('button',{name:'Hervat regie'})).toBeDisabled()
 for(const key of ['n','t','Space'])await page.keyboard.press(key)
 await page.goto(origin+'/#/live/'+crypto.randomUUID())
 await expect(page.getByRole('button',{name:'Naar de shows'})).toBeVisible()
 await expect(desk).toHaveCount(0)
 await expect(page.locator('.rd-workspace')).toHaveCount(0)
 assert.deepEqual(mutations.filter(path=>path.startsWith('/api/bingo/games/')),[moments(second.id)])
 assert.deepEqual(issues,[])
 console.log('Live regie 2D, startblokkade, Preview, TAKE, uitgebreide regie, tweede regievenster en showbinding geslaagd')
}finally{await browser.close();await db.close()}
