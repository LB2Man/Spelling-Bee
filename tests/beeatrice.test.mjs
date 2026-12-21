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
 const result=await validatedReply({picks:[{index:0,name:'Made up',reason:'bad'},{index:1,name:'Silence',reason:'Sounds cannot travel through the area.'}]},options).json()
 assert.equal(result.picks.length,1)
 assert.equal(options[result.picks[0].index][0],'Silence')
})
