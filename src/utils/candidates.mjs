import {CANDIDATES,EVIDENCE,slotLevel} from './intent.mjs'
import {evidence,find,groupsByBook,sourceQuery,spokenLimits} from './finder.mjs'

const list=v=>Array.isArray(v)?v:v?[v]:[]
const folded=text=>String(text||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()

/** The player's class entries. A class picked in the form replaces whatever the AI understood. */
function casters(intent,selected){
 if(!selected)return intent.characters
 const match=intent.characters.find(c=>c.class===selected)
 return [match||{class:selected,level:intent.characters.length?undefined:intent.level}]
}

/**
 * Turn one understood request into rules, the spells that satisfy all of them, and the best candidates.
 * Every rule here is checked against the active campaign catalog, never against the AI's memory.
 */
export function plan(spells,question,intent,{caster='',max=9,exclude=/** @type {string[]} */([]),focus=false}={}){
 const people=casters(intent,caster)
 const spoken=spokenLimits(question)
 const limit=Math.min(max,intent.maxSpellLevel??9,people.length?9:slotLevel({level:intent.level}))
 const code=sourceQuery(question).code||(intent.book?sourceQuery('from '+intent.book).code:undefined)
 const books=code?groupsByBook[code]||[code]:[]
 const noFocus=focus||spoken.noFocus||intent.noConcentration
 const avoidTypes=[...new Set([...intent.avoidDamageTypes,...(spoken.noFire?['Fire']:[])])]
 const avoidTimes=[...new Set([...intent.avoidCastingTimes,...spoken.avoidTimes])]
 // The player's own words win when the AI asks for the very thing they ruled out.
 const castingTime=avoidTimes.includes(intent.castingTime)?undefined:intent.castingTime
 const harmless=spoken.harmless||intent.damage==='forbidden'
 const noVerbal=spoken.noVerbal||intent.noVerbal
 /** @type {[string,(s:any)=>any][]} label shown to the player, and its test */
 const rules=[
   ['',s=>s.level<=limit&&!exclude.includes(s.id)],
   ['',s=>!people.length||people.some(p=>s.classes.includes(p.class)&&s.level<=slotLevel(p))]
 ]
 const rule=(on,label,test)=>{if(on)rules.push([label,test])}
 rule(code,code||'',s=>books.some(b=>s.source===b||Object.hasOwn(s.alsoIn||{},b)))
 rule(intent.exactSpellLevel!==undefined,intent.exactSpellLevel?'Spell level '+intent.exactSpellLevel:'Cantrips',s=>s.level===intent.exactSpellLevel)
 rule(noFocus,'No concentration',s=>!s.concentration)
 rule(harmless,'No damage',s=>!s.damage)
 rule(!harmless&&intent.damage==='required','Deals damage',s=>s.damage)
 // A spell that can deal another type, such as Chromatic Orb, still works.
 rule(avoidTypes.length,'No '+avoidTypes.join(', ').toLowerCase(),s=>!list(s.damage?.type).length||list(s.damage.type).some(t=>!avoidTypes.includes(t)))
 rule(castingTime,castingTime||'',s=>s.castingTime===castingTime)
 rule(avoidTimes.length,'No '+avoidTimes.join(', ').toLowerCase(),s=>!avoidTimes.includes(s.castingTime))
 rule(intent.schools.length,intent.schools.join(', '),s=>intent.schools.includes(s.school))
 rule(intent.avoidSchools.length,'No '+intent.avoidSchools.join(', ').toLowerCase(),s=>!intent.avoidSchools.includes(s.school))
 rule(intent.ritual,'Ritual',s=>s.ritual)
 rule(noVerbal,'No verbal component',s=>s.components?.verbal===false)
 rule(intent.noSomatic,'No somatic component',s=>s.components?.somatic===false)
 rule(intent.noCostlyMaterials,'No costly components',s=>!s.components?.cost)
 rule(intent.noSavingThrow,'No saving throw',s=>!s.savingThrow?.length)

 const eligible=spells.filter(s=>rules.every(([,test])=>test(s)))
 const cap=Math.min(limit,people.length?Math.max(...people.map(slotLevel)):9)
 const who=people.map(p=>p.class+(p.level?' '+p.level:'')).join(' / ')
 const filters=[who||'All classes','≤ '+cap,...rules.map(([label])=>label).filter(Boolean)]
 return {eligible,filters,cap,noFocus,caster:people.length===1?people[0].class:'',candidates:rank(eligible,question,intent,cap)}
}

/** Spells named in the question, then the AI's ideas and on-device matches, then rules text matches. */
function rank(eligible,question,intent,cap){
 const asked=' '+folded(question)+' '
 const names=s=>[s.name,...(s.aliases||[])].map(folded)
 const ideas=intent.ideas.map(folded)
 const local=find(eligible,question,{},cap).hits
 const rows=eligible.map(s=>({s,name:folded(s.name),short:folded(s.summary),long:folded([s.description,s.areaOfEffect,s.conditions].join(' '))}))
 // Rare words say more about a request than common ones such as "creature".
 const terms=[...new Set(intent.terms.map(folded))].filter(t=>t.length>2).map(term=>{
   const seen=rows.filter(r=>r.name.includes(term)||r.short.includes(term)||r.long.includes(term)).length
   return {term,rarity:Math.log(1+rows.length/(1+seen))}
 })
 return rows.map(({s,name,short,long})=>{
   const idea=ideas.findIndex(i=>names(s).includes(i)),found=local.indexOf(s.id)
   const text=terms.reduce((n,{term,rarity})=>n+rarity*(name.includes(term)?4:short.includes(term)?3:long.includes(term)?1:0),0)
   const type=list(s.damage?.type).some(t=>intent.damageTypes.includes(t))?6:0
   return {s,score:(names(s).some(n=>n&&asked.includes(' '+n+' '))?1000:0)+(idea<0?0:200-idea)+(found<0?0:100-found)+text+type}
 }).sort((a,b)=>b.score-a.score||b.s.level-a.s.level||a.s.name.localeCompare(b.s.name)).slice(0,CANDIDATES).map(r=>r.s)
}

/** Table rows for the second AI call. A short list leaves room for the actual rules text. */
export const candidateOptions=candidates=>candidates.map(s=>[s.name.slice(0,100),s.level,Number(!!s.concentration),evidence(s,EVIDENCE)])

const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
const numbers=text=>text.toLowerCase().replace(/(\d),(?=\d{3})/g,'$1').match(/\d+d\d+|\d+/g)||[]
/**
 * Return the reason only when its numbers appear in the spell's own rules or the question, and it doesn't
 * deny or invent concentration. An empty result makes the site show the catalog summary instead.
 */
export function checkedReason(reason,s,question=''){
 const source=[question,s.level,s.range,s.duration,s.castingTime,s.areaOfEffect,s.damage?.dice,s.components?.cost,s.summary,s.description,s.higherLevels].join(' ').toLowerCase()
 const known=new Set([...numbers(source),...words.flatMap((w,i)=>new RegExp('\\b'+w+'\\b').test(source)?[String(i)]:[])])
 if(numbers(reason).some(n=>!known.has(n)))return ''
 const denies=/\b(?:without|no|not? (?:need|require|use)s?|(?:doesn['’]t|does not) (?:need|require|use))(?: any| your)? concentrat|(?:בלי|ללא|לא דורש(?:ת)?|לא צריך) ריכוז/i.test(reason)
 const claims=/\b(?:requires|needs|uses|takes)(?: your)? concentration/i.test(reason)
 return s.concentration&&denies||!s.concentration&&claims?'':reason
}
