import {test} from 'node:test'
import assert from 'node:assert/strict'
import {change,read,pool,duration,readyPeople,approvedChat,ledText,screenName,personId} from '../momenten/model.js'
import {pngSize} from '../momenten/png.js'
import {send,markShow,momentBlocked} from '../momenten/store.js'

const game=()=>({
 id:'oefenshow',state:{},orders:[],
 books:['Noor','Noor','Sem','Piet','Loka'].map((name,i)=>({
   id:'boek-'+i,accountId:'gezin-'+Math.floor(i/3),profileId:name,name:name+' Test',ticket:String(i+1).padStart(4,'0'),admitted:true
 })),
 plan:{blocks:[1,2,3,4].map(n=>({type:'round',id:'ronde-'+n})),prizes:[1,2,3].map(n=>({id:'prijs-'+n,title:'Oefenprijs '+n}))}
})
function setup(){
 const t={game:game(),m:read(),time:1000,device:'telefoon'}
 t.run=(type,data={},pick=list=>list[0])=>{
   const c=t.m.call,round=data.round??c?.round??1
   const cmd={type,round,id:c?.id,nonce:c?.nonce,sequence:c?.sequence,device:t.device,game:t.game,prize:t.game.plan.prizes[round-1],...data}
   return change(t.m,cmd,t.time,pick)
 }
 t.arm=(round=1)=>{t.run('hold',{round});t.run('invite',{round});t.run('accept');t.run('arm')}
 t.reload=()=>{t.m=read(JSON.stringify(t.m))}
 return t
}
test('reguliere app zonder dev-vlag schrijft geen oefenopdrachten',async()=>{
 markShow('voorbeeld')
 assert.equal(momentBlocked('voorbeeld'),false)
 await assert.rejects(send('voorbeeld',{type:'hold'}),/actuele show in de regie/)
})
test('belbeperking per profiel en winkans per boekje, blokkades en retouren tellen mee',()=>{
 const t=setup(),g=t.game
 const one=g.books[0]
 assert.equal(readyPeople(g,t.m).length,4)
 assert.equal(pool(g).length,5)
 g.callHistory=[{...one,gameId:'ander'}]
 assert.equal(readyPeople(g,t.m).length,4)
 g.participation=[{...one,parentConsent:false}]
 assert.deepEqual(readyPeople(g,t.m).map(b=>b.name),['Sem','Piet','Loka'])
 assert.equal(pool(g).length,5)
 g.orders=[{bookIds:['boek-3'],refund:{state:'pending'}}]
 g.blockedAccounts=['gezin-0']
 assert.deepEqual(pool(g).map(b=>b.ticket),['0005'])
})
test('handmatige oproepen en gemiste of geweigerde gesprekken blijven gereserveerd',()=>{
 const t=setup()
 t.run('remember',{id:personId(t.game.books[0]),name:'Noor'})
 t.run('invite')
 assert.equal(t.m.call.name,'Sem')
 t.run('decline')
 t.run('invite')
 assert.equal(t.m.call.name,'Piet')
 t.time=t.m.call.until
 assert.throws(()=>t.run('accept'))
 t.run('timeout')
 t.reload()
 assert.deepEqual(t.m.history.map(h=>h.outcome),[undefined,'decline','timeout'])
 assert.equal(readyPeople(t.game,t.m).length,1)
 assert.equal(pool(t.game).length,5)
})
test('drie lotingen, vaste resultaten, geen dubbele beller en geen vierde trekking',()=>{
 const t=setup(),saved=structuredClone(t.game)
 for(const round of [1,2,3]){
   t.arm(round)
   t.run('press')
   assert.throws(()=>t.run('reveal'))
   t.time=t.m.call.until
   t.run('reveal',{},items=>items.at(-1))
   t.reload()
   assert.throws(()=>t.run('manual',{round,confirm:true,reason:'oefening'}))
   assert.equal(t.m.results[round].ticket,'0005')
   assert.equal(t.m.results[round].prizeId,'prijs-'+round)
   assert.throws(()=>t.run('display',{value:null}))
   t.time+=duration
   t.run('display',{value:{type:'draw',round,ticket:'9999'}})
   assert.equal(t.m.display.ticket,'0005')
   t.run('resume',{round})
 }
 assert.deepEqual(Object.values(t.m.results).map(r=>r.theme),['vuurwerk','machine','geluksvuur'])
 assert.equal(new Set(t.m.history.map(h=>h.id)).size,3)
 assert.deepEqual(t.game,saved)
 assert.throws(()=>t.run('invite',{round:4}))
})
test('alleen de gekozen speler in het opnemende venster met de actuele vrijgave kan drukken',()=>{
 const t=setup()
 t.run('invite')
 t.run('accept')
 assert.throws(()=>t.run('press'))
 const max=t.m.call.until
 t.time=max-1000
 t.run('arm')
 assert.equal(t.m.call.until,max)
 for(const data of [{device:'ander'},{id:'ander'},{nonce:'oud'},{sequence:'andere'},{round:3}])assert.throws(()=>t.run('press',data))
 t.time=max
 assert.throws(()=>t.run('press'))
 t.run('timeout')
 assert.deepEqual(t.m.results,{})
})
test('een druk blijft bij herladen en een tijdelijk geblokkeerde loting bewaard',()=>{
 const t=setup()
 t.arm()
 t.run('press')
 for(const type of ['press','end','timeout','decline','arm'])assert.throws(()=>t.run(type))
 t.time=t.m.call.until
 t.game.state.pending={id:'open'}
 assert.throws(()=>t.run('reveal'))
 t.run('stopFailed')
 t.reload()
 assert.equal(t.m.call.status,'waiting')
 assert.throws(()=>t.run('end'))
 t.game.state.pending=null
 t.run('reveal')
 assert.equal(t.m.results[1].caller,'Noor')
 assert.throws(()=>t.run('reveal'))
})
test('handmatig starten vraagt een bevestiging en reden, met unieke beschikbare loten',()=>{
 const t=setup(),a={confirm:true,reason:'oefening'}
 for(const variant of [{confirm:true},{reason:'oefening'}])assert.throws(()=>t.run('manual',variant))
 t.game.state.window={status:'open'}
 assert.throws(()=>t.run('manual',a))
 t.game.state.window=null
 t.game.books[0].ticket='0002'
 assert.throws(()=>t.run('manual',a))
 t.game.books.shift()
 t.run('manual',a)
 assert.equal(t.m.results[1].reason,'oefening')
 assert.equal(t.m.results[1].ticket,'0002')
})
test('LED toont alleen de gecontroleerde voornaam en exacte tekst, nooit gewijzigde of ingetrokken berichten',()=>{
 const t=setup(),messages=['a','b','c','d'].map(id=>({id,name:'Noor Test',text:'Geluk '+id,role:'player',memberId:'fictief'}))
 const approve=message=>t.run('approve',{id:message.id,on:true,message})
 messages.slice(0,3).forEach(approve)
 assert.equal(t.m.display,null)
 assert.throws(()=>approve(messages[3]))
 assert.throws(()=>t.run('display',{value:{type:'chat',ids:['a','a'],until:3000}}))
 t.run('display',{value:{type:'chat',ids:['a','b','c'],until:3000}})
 const view=now=>approvedChat(t.m,messages,t.m.display,now)
 assert.equal(view(3000).length,0)
 assert.equal(view(2999).length,3)
 messages[1].deleted=true
 messages[2].text='Bewerkte tekst'
 assert.deepEqual(view(2999),[{id:'a',name:'Noor',text:'Geluk a'}])
 t.run('approve',{id:'a',on:false})
 assert.deepEqual(view(2999),[])
 for(const text of ['ABCD-0001','www.voorbeeld.invalid','x@voorbeeld.invalid','06 00 11 22 33','a'.repeat(63)])assert.equal(ledText({...messages[0],text}),null)
 assert.equal(screenName('x@voorbeeld.invalid'),'Speler')
})
test('een bewerkt scherm beïnvloedt het spel niet en heeft alleen een klok bij start of pauze',()=>{
 const t=setup(),saved=structuredClone(t.game)
 for(const screen of ['start','pauze','einde']){
   const draft={screen,title:'Voorbeeld',line:'Bijschrift'}
   t.run('screen',draft)
   assert.equal(t.m.display,null)
   t.run('display',{save:true,value:{type:'screen',...draft,end:90000}})
   assert.equal(t.m.display.end,screen==='einde'?null:90000)
   t.run('display',{value:null})
 }
 assert.deepEqual(t.game,saved)
})
test('de PNG-lezer weigert een vermomd, beschadigd, te groot of te breed bestand',()=>{
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
 assert.deepEqual(pngSize(png),{width:1,height:1})
 const wide=Buffer.from(png)
 wide.writeUInt32BE(8193,16)
 for(const bad of [wide,Buffer.alloc(64),png.slice(0,-1),Buffer.concat([png,png]),Buffer.alloc(3*1024*1024+1)])assert.throws(()=>pngSize(bad))
})
test('een ingetrokken beltoestemming blokkeert de vrijgave en laat lotkansen intact',()=>{
 const t=setup()
 t.run('invite')
 t.run('accept')
 t.game.participation=[{...t.game.books[0],callPermission:false}]
 assert.throws(()=>t.run('arm'),/beschikbaar/)
 assert.equal(pool(t.game).length,5)
})
