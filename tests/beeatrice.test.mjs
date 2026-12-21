import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {find} from '../src/utils/finder.mjs'
import handler from '../netlify/functions/beeatrice.mjs'
const {spells}=JSON.parse(readFileSync('src/data/catalog.json'))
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
