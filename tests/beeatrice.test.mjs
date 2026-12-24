import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {find} from '../src/utils/finder.mjs'
import handler from '../netlify/functions/beeatrice.mjs'
const {spells}=JSON.parse(readFileSync('src/data/catalog.json'))
test('everyday descriptions prioritize effects over similar names',()=>{
 for(const [q,id] of [
   ['I want a big boom','fireball'],['אני רוצה פיצוץ גדול','fireball'],
   ['a level 3 wizard who wants to blow stuff up','shatter'],
   ['I need a big boom but no damage','minor-illusion'],
   ['push everyone away from me','thunderwave'],['read their mind','detect-thoughts']
 ]) assert.equal(find(spells,q).hits[0],id,q)
 assert.deepEqual(find(spells,'level 1 wizard big boom').hits,['thunderwave','thunderclap'])
 assert.ok(!find(spells,'a big boom without fire').hits.includes('fireball'))
})
test('AI names must exist and pass campaign, class and level checks',()=>{
 const ai={names:['Invented Blast','Fireball','Shatter'],terms:['explosion']}
 assert.equal(find(spells,'level 3 wizard big boom',ai).hits[0],'shatter')
 assert.ok(!find(spells.filter(s=>s.id!=='fireball'),'big boom',ai).hits.includes('fireball'))
 assert.equal(find(spells,'cross solid stone',{names:['Passwall']}).hits[0],'passwall')
})
test('English and Hebrew escape requests respect level and focus',()=>{
 for(const q of ['level 5 wizard escape without concentration','אשף רמה 5 רוצה לברוח בלי ריכוז']){
  const {hits}=find(spells,q)
  assert.equal(hits[0],'misty-step')
  for(const id of hits){
   const s=spells.find(x=>x.id===id)
   assert.ok(s.classes.includes('Wizard')&&s.level<=3&&!s.concentration)
  }
 }
})
test('only active records, honoring book exclusions and modified concentration',()=>{
 const changed=spells.filter(s=>s.id!=='misty-step').map(s=>({...s,concentration:true}))
 assert.deepEqual(find(changed,'escape without concentration').hits,[])
 assert.ok(!find(spells,'escape',{},9,'',['misty-step']).hits.includes('misty-step'))
})
test('character concept',()=>assert.deepEqual(find(spells,'level 5 wizard who controls time').hits.slice(0,2),['haste','slow']))
test('reject cross-origin queries',async()=>{
 assert.equal((await handler(new Request('https://example.org/api/beeatrice',{method:'POST',headers:{origin:'https://other.org','content-type':'application/json'}}))).status,403)
})

import {shortlist} from '../src/utils/finder.mjs'
import {validatedReply} from '../netlify/functions/beeatrice.mjs'
test('AI pool honors DM changes, book exclusions, class, level and concentration',()=>{
 const {options,eligible}=shortlist(spells,'level 5 Wizard without concentration',9,'',['fireball'])
 assert.ok(options.length>10)
 assert.ok(eligible.every(s=>s.classes.includes('Wizard')&&s.level<=3&&!s.concentration&&s.id!=='fireball'))
 assert.ok(options.every(row=>row.length===4))
})
test('interpretation can choose any eligible effect, never an invented spell',async()=>{
 const {options}=shortlist(spells,'Help me keep a secret')
 const result=validatedReply({picks:[{name:'Made up',why:'bad'},{name:'Silence',quote:'no sound',why:'Sounds cannot travel through the area.'}]},options)
 assert.equal(result.picks.length,1)
 assert.equal(options[result.picks[0].index][0],'Silence')
})

test('full Warcraft Warlock list skips Gemini',()=>{
 const pool=shortlist(spells,'what are the new spells for warlock from the new world of warcraft book')
 assert.equal(pool.listing,'D&D: World of Warcraft')
 assert.deepEqual(pool.options,[])
 assert.deepEqual(pool.eligible.map(s=>s.name),['Entropic Embrace','Curse of Agony',"Hand of Gul'dan",'Rain of Fire'])
 assert.equal(shortlist(spells,'WoW spells for warlocks',0).eligible.length,0)
 assert.equal(shortlist(spells,'WoW spells for warlocks',2).eligible.length,2)
})
test('effect questions keep AI options within the requested book',()=>{
 const pool=shortlist(spells,'Warlock spells from Warcraft that deal fire damage')
 assert.ok(pool.options.length && pool.eligible.every(s=>s.source==='WoW'&&s.classes.includes('Warlock')))
 assert.deepEqual(shortlist(spells,'wow I want a big boom').eligible,shortlist(spells,'I want a big boom').eligible)
})
test('Gemini quota response contains no provider details',async t=>{
 const old=process.env.GEMINI_API_KEY
 process.env.GEMINI_API_KEY='test'
 t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old})
 t.mock.method(globalThis,'fetch',async()=>new Response('private',{status:429}))
 const r=await handler(new Request('https://example.org/api/beeatrice',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:JSON.stringify({question:'fire',character:'',rules:'',language:'English',options:[['Fireball',3,0,'fire']]})}))
 assert.equal(r.status,429)
 assert.deepEqual(await r.json(),{code:'rate_limit'})
})

test('hard requirements apply before AI ranking',()=>{
 for(const [question,id,check] of [
   ['level 5 wizard escape as a bonus action without concentration','misty-step',s=>s.level<=3&&s.classes.includes('Wizard')&&!s.concentration&&s.castingTime==='Bonus Action'],
   ['I need a big boom without fire','shatter',s=>![].concat(s.damage?.type).includes('Fire')||s.damage.type.length>1&&s.id!=='meteor-swarm'], // the caster may pick another type
  
   ['I cannot speak, help me escape','counterspell',s=>s.components.verbal===false],
   ['level 3 spells for a wizard','fireball',s=>s.level===3&&s.classes.includes('Wizard')],
   ['list wizard ritual spells','find-familiar',s=>s.ritual&&s.classes.includes('Wizard')]
 ]){
   const pool=shortlist(spells,question)
   assert.ok(pool.eligible.some(s=>s.id===id),question)
   assert.ok(pool.eligible.every(check),question)
   if(question.startsWith('list'))assert.equal(pool.options.length,0)
 }
})
test('model evidence includes timing, source, range and damage within request limit',()=>{
 const {options}=shortlist(spells,'I need a big boom')
 const effect=options.find(row=>row[0]==='Fireball')[3]
 for(const fact of ['XPHB','Action','150 feet','8d6'])assert.ok(effect.includes(fact),fact)
 assert.ok(Buffer.byteLength(JSON.stringify({question:'x'.repeat(600),options}))<180000)
})
test('everyday problems work even offline',()=>{
 for(const [question,id] of [['my friend is falling','feather-fall'],['open a locked door','knock'],['help me breathe underwater','water-breathing'],['translate ancient writing','comprehend-languages']]){
   assert.equal(find(spells,question).hits[0],id)
 }
})

test('source and damage restrictions combine, with no unrelated fillers',()=>{
 const pool=shortlist(spells,'Warlock spells from Warcraft that deal fire damage')
 assert.ok(pool.eligible.some(s=>s.id==='rain-of-fire'))
 assert.ok(!pool.eligible.some(s=>s.id==='curse-of-agony'))
 assert.ok(shortlist(spells,'a harmless boom').eligible.every(s=>!s.damage))
 assert.ok(shortlist(spells,'list Eberron spells').listing)
 assert.equal(shortlist(spells,'I want to resist fire damage').eligible.length,spells.length)
})

test('preserve an already spent bonus action',()=>{
 const pool=shortlist(spells,'I used my bonus action. Help me get away.')
 assert.ok(pool.eligible.length>0&&pool.eligible.every(s=>s.castingTime!=='Bonus Action'))
})

test('a blast needs an area, while a sound effect can be harmless',()=>{
 const pool=shortlist(spells,'I’m a level 3 wizard. I want a big boom without fire')
 assert.ok(pool.eligible.some(s=>s.id==='shatter'))
 assert.ok(!pool.eligible.some(s=>['catapult','fireball'].includes(s.id)))
 assert.ok(shortlist(spells,'I want a big boom').eligible.some(s=>s.id==='fireball'))
 assert.ok(shortlist(spells,'I want a big boom but no damage').eligible.some(s=>s.id==='minor-illusion'))
 assert.ok(shortlist(spells,'protect me against explosions').eligible.some(s=>s.id==='absorb-elements'))
})
