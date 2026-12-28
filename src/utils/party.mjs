// What a party can do together, worked out from its members' spells. Everything is computed on the device.
import {blank,caster,normalize,summary,totalLevel} from './character.mjs'
import {slotLevel} from './request.mjs'
import {effects,targets} from './metadata.mjs'
import {findCombos} from './combos.mjs'

export const MAX_MEMBERS=8
const set=text=>new Set(text.trim().split(/\s+/))
const ids=v=>[...new Set((Array.isArray(v)?v:[]).filter(x=>typeof x==='string'&&/^[a-z0-9-]{1,128}$/.test(x)))].slice(0,400)

/** @typedef {{id:string,from:string,profile:import('./character.mjs').Character,known:string[],prepared:string[],label?:string}} Member */
/**
 * A member is a character profile without its story, plus the spells they have. The backstory, personality and
 * equipment never enter a party, even when a player shares their whole profile.
 * @returns {Member}
 */
export function member(data,id=data?.id){
 const {name,species,classes,abilities,spellAbility,attackBonus,saveDC,preferences,features}=normalize(data?.profile)
 const known=ids(data?.known)
 return {id:typeof id==='string'&&/^[\w-]{1,128}$/.test(id)?id:'',from:typeof data?.from==='string'&&/^[\w-]{1,128}$/.test(data.from)?data.from:'',
  profile:{...blank(),name,species,classes,abilities,spellAbility,attackBonus,saveDC,preferences:preferences.slice(0,200),features:features.slice(0,300)},known,prepared:ids(data?.prepared).filter(x=>known.includes(x))}
}
/** @returns {Member[]} */
export function readParty(text){
 try{const rows=JSON.parse(text||'[]');return Array.isArray(rows)?rows.slice(0,MAX_MEMBERS).map(r=>member(r)).filter(m=>m.id):[]}catch{return []}
}
export const nameOf=m=>m.label||m.profile.name||m.profile.classes[0].class||'Someone'
/** Two nameless Wizards become "Wizard" and "Wizard 2", so that every step says who does it. @param {Member[]} party @returns {Member[]} */
export function distinct(party){
 const seen=new Map()
 return party.map(m=>{const name=nameOf({...m,label:''}),n=(seen.get(name)||0)+1;seen.set(name,n);return n>1?{...m,label:name+' '+n}:m})
}
/** "Level 7 Wizard", as it stands under a name. */
export const role=m=>m.profile.classes.filter(c=>c.class).map(c=>'Level '+c.level+' '+[c.subclass,c.class].filter(Boolean).join(' ')).join(', ')
/** "Mira (Cleric 5)", or just the class when there is no name. */
export const title=m=>[m.profile.name,summary(m.profile)].filter(Boolean).join(' · ')||'New member'
const martial=m=>m.profile.classes.some(c=>['Fighter','Rogue','Monk','Barbarian','Paladin','Ranger'].includes(c.class))

/** Whether this character has spells of their own. A Fighter or Rogue does only with the right subclass. */
export const casts=(m,spells)=>caster(m.profile,spells).some(c=>slotLevel(c)>0&&(!!c.third||spells.some(s=>s.classes.includes(c.class)||(s.subclasses||[]).includes(c.subclass||'-'))))

/** Could this character have the spell, by class, subclass and level? */
export function allowed(m,s,spells){
 return caster(m.profile,spells).some(c=>s.level<=slotLevel(c)&&(!(c.third&&!c.list)&&s.classes.includes(c.list||c.class)||c.subclass&&s.subclasses?.includes(c.subclass)))
}
/** Spells a member can cast. `all` adds what their class could prepare or learn. */
export function repertoire(m,spells,mode='ready'){
 if(mode==='all')return new Set(spells.filter(s=>allowed(m,s,spells)).map(s=>s.id))
 const own=mode==='known'||!m.prepared.length?m.known:[...m.prepared,...m.known.filter(id=>spells.some(s=>s.id===id&&s.level===0))]
 // A spell above the character's slots, for example from an old spellbook, can't be cast.
 const top=Math.max(-1,...caster(m.profile,spells).map(slotLevel))
 return new Set(spells.filter(s=>own.includes(s.id)&&s.level<=top).map(s=>s.id))
}

/** @type {Record<string,{title:string,ids:Set<string>,test:(s:any)=>boolean}>} */
const goals={
 reach:{title:'Reach flying enemies',ids:set('fly levitate misty-step dimension-door spider-climb jump polymorph wind-walk arcane-gate vortex-warp earthbind investiture-of-wind gaseous-form'),
  test:s=>/\bfly(?:ing)? speed\b/i.test(s.description)},
 protect:{title:'Protect them',ids:set('shield-of-faith warding-bond sanctuary aid stoneskin protection-from-energy freedom-of-movement death-ward greater-invisibility invisibility protection-from-evil-and-good barkskin mage-armor heroism haste intellect-fortress mind-blank aura-of-life aura-of-purity beacon-of-hope healing-word cure-wounds mass-healing-word resistance foresight circle-of-power holy-aura lesser-restoration'),
  test:s=>effects(s).includes('Protection')&&targets(s).includes('Ally')},
 strike:{title:'Help them hit harder',ids:set('haste bless greater-invisibility enlarge-reduce faerie-fire holy-weapon elemental-weapon magic-weapon heroism crusaders-mantle hold-person hold-monster guidance foresight enhance-ability web blindness-deafness slow bane'),
  test:s=>effects(s).includes('Buff')&&targets(s).includes('Ally')},
}
const quiet=['Communication','Detection','Exploration','Teleportation','Movement','Transformation','Utility']
/** @type {[string,(s:any)=>boolean][]} */
const needs=[['Healing',s=>s.healing],['Bring back the dead',s=>/^(?:revivify|raise-dead|resurrection|true-resurrection|reincarnate)$/.test(s.id)],['Remove conditions',s=>!!s.removes?.length||/restoration$/.test(s.id)],['Damage to groups',s=>!!s.damage&&!!s.areaOfEffect],['Crowd control',s=>effects(s).includes('Crowd control')],['Protection',s=>effects(s).includes('Protection')],['Travel',s=>['Teleportation','Movement'].some(e=>effects(s).includes(e))],['Finding things out',s=>['Detection','Communication'].some(e=>effects(s).includes(e))]]

/** What the party's spells cover, and what nobody has. */
export function coverage(party,spells,mode='ready'){
 const sets=party.map(m=>repertoire(m,spells,mode))
 return needs.map(([name,test])=>({name,by:party.filter((m,i)=>spells.some(s=>sets[i].has(s.id)&&test(s))).map(nameOf)}))
}
/** Combinations between members, or by one member alone. */
export function partyCombos(party,spells,{mode='ready',about='',kind,limit=8}={}){
 const sets=party.map(m=>repertoire(m,spells,mode)),out=new Map()
 for(let i=0;i<party.length;i++)for(let j=i;j<party.length;j++){
  if(about&&![party[i].id,party[j].id].includes(about))continue
  const {combos}=findCombos(spells,{kind,mine:sets[i],theirs:i===j?undefined:sets[j],casters:i===j?1:2,people:[nameOf(party[i]),nameOf(party[j])],each:1,limit})
  for(const c of combos)if(!out.has(c.spells.join('+'))||out.get(c.spells.join('+')).score<c.score)out.set(c.spells.join('+'),c)
 }
 // Working together comes first, because that is what a party is for.
 return [...out.values()].sort((a,b)=>b.casters-a.casters||b.score-a.score).slice(0,limit)
}
/** A spell that helps nobody but its caster is no help to someone else. */
const onlySelf=s=>s.range==='Self'&&!s.areaOfEffect&&!/\b(?:all(?:y|ies)|willing|friendly|creatures? (?:you choose|of your choice)|weapons? held|within)\b/i.test(s.description||'')
function helpers(party,spells,goal,mode,except){
 const others=party.filter(m=>m.id!==except?.id),sets=others.map(m=>repertoire(m,spells,mode)),g=goals[goal]
 return spells.filter(s=>!(except&&onlySelf(s))&&!(s.id==='mage-armor'&&except&&martial(except))&&(s.source!=='Homebrew'&&!s.modified?g.ids.has(s.id):g.test(s)))
  .map(s=>({id:s.id,name:s.name,level:s.level,concentration:s.concentration,why:s.summary||'',by:others.filter((_,i)=>sets[i].has(s.id)).map(nameOf)}))
  .filter(r=>r.by.length).sort((a,b)=>a.level-b.level||a.name.localeCompare(b.name))
}

/* ---------- What a spell does for a class feature. Only spells whose own text says so are here. ---------- */
const advantage={'faerie-fire':'outlines the enemy',web:'restrains the enemy',entangle:'restrains the enemy','hold-person':'paralyzes a Humanoid','hold-monster':'paralyzes the enemy','blindness-deafness':'blinds the enemy','greater-invisibility':'hides them until it ends, even while they attack',foresight:'lets them see what comes next'}
const everyHit={bless:'adds 1d4 to every attack roll','holy-weapon':'adds 2d8 Radiant damage to every hit with the weapon','crusaders-mantle':'adds 1d4 Radiant damage to every weapon hit nearby','elemental-weapon':'adds to every attack and hit with the weapon','magic-weapon':'adds to every attack and damage roll with the weapon','enlarge-reduce':'adds 1d4 damage to every weapon hit while enlarged'}
const paralyze={'hold-person':'paralyzes a Humanoid','hold-monster':'paralyzes the enemy'}
const level=(m,names,at=1)=>m.profile.classes.some(c=>names.includes(c.class)&&c.level>=at)
/** @type {[string,(m:Member)=>boolean,Record<string,string>,(who:string)=>string][]} */
const features=[
 ['Sneak Attack',m=>level(m,['Rogue']),advantage,who=>'Attacks then have Advantage, which is one of the ways '+who+' can use Sneak Attack.'],
 ['Extra Attack',m=>level(m,['Fighter','Barbarian','Monk','Paladin','Ranger'],5),everyHit,who=>who+' attacks more than once each turn, so it counts every time.'],
 ['Critical hits up close',m=>level(m,['Paladin','Fighter','Barbarian','Monk']),paralyze,who=>'A hit from within 5 feet is then a Critical Hit, so '+who+' should be next to the target.'],
]
/** What the others' spells do for one member's class features, and who casts them. @param {Member[]} party @returns {{name:string,rows:{id:string,name:string,by:string[],feature:string,why:string}[]}[]} */
export function support(party,spells,mode='ready'){
 const sets=party.map(m=>repertoire(m,spells,mode))
 return party.map(m=>{
  const used=new Set(),rows=features.filter(([,has])=>has(m)).flatMap(([feature,,table,why])=>Object.keys(table).flatMap(id=>{
   const s=spells.find(x=>x.id===id),by=party.filter((o,i)=>o.id!==m.id&&sets[i].has(id)).map(nameOf)
   // A DM can rewrite a spell, and then this table no longer knows what it does.
   if(!s||s.modified||!by.length||used.has(id))return []
   used.add(id)
   return [{id,name:s.name,by,feature,why:s.name+' '+table[id]+'. '+why(nameOf(m))}]
  }).slice(0,2))
  return {name:nameOf(m),rows}
 }).filter(x=>x.rows.length)
}
const list=(names,most=6)=>names.length>most?names.slice(0,most).join(', ')+' and '+(names.length-most)+' more':names.length>1?names.slice(0,-1).join(', ')+' and '+names.at(-1):names.join('')
/** Concentration, overlaps and gaps, in the party's own spells. @returns {{title:string,lines:string[]}[]} */
export function insights(party,spells,mode='ready',combos=/** @type {any[]} */([])){
 const own=party.map(m=>{const has=repertoire(m,spells,mode);return spells.filter(s=>has.has(s.id))}),out=[]
 const casters=party.map((m,i)=>({name:nameOf(m),leveled:own[i].filter(s=>s.level),held:own[i].filter(s=>s.level&&s.concentration)})).filter(x=>x.leveled.length)
 const holding=casters.filter(x=>x.held.length)
 if(holding.length){
  const lines=[holding.length>1?'Each caster can hold one Concentration spell, so the party can keep '+holding.length+' going at once.':holding[0].name+' is the only one with Concentration spells, and can hold one at a time.']
  const pair=combos.find(c=>c.casters===2&&c.spells.length===2&&c.spells.every(id=>spells.find(s=>s.id===id)?.concentration))
  if(pair)lines.push('Good to hold together: '+pair.names.map((n,i)=>n+' ('+pair.who[pair.by[i]]+')').join(' and ')+'.')
  for(const x of holding)if(x.held.length>2&&x.held.length/x.leveled.length>.6)lines.push(x.held.length+' of '+x.name+'’s '+x.leveled.length+' leveled spells need Concentration. A few without it would give more to do each turn.')
  out.push({title:'Concentration',lines})
 }
 const both=spells.filter(s=>s.level&&own.filter(l=>l.includes(s)).length>1)
 if(both.length){
  const lasting=both.filter(s=>s.duration!=='Instantaneous'),lines=[list(both.map(s=>s.name))+(both.length>1?' are each':' is')+' known by more than one of you.']
  if(lasting.length)lines.push('Two castings of '+(lasting.length===1?lasting[0].name:'the same lasting spell')+' don’t add up on one target, so one of you could choose something else.')
  out.push({title:'Overlap',lines})
 }
 const gaps=[],missing=coverage(party,spells,mode).filter(c=>!c.by.length).map(c=>c.name.toLowerCase())
 if(missing.length&&casters.length)gaps.push('Nobody has a spell for: '+list(missing,8)+'.')
 const harm=own.flat().filter(s=>s.damage?.type),types=new Set(harm.flatMap(s=>[s.damage.type].flat()))
 if(new Set(harm.map(s=>s.id)).size>2&&types.size===1)gaps.push('All your damage spells deal '+[...types][0]+' damage. An enemy that resists it is a problem.')
 const empty=party.filter(m=>casts(m,spells)&&!m.known.length).map(nameOf)
 if(empty.length)gaps.push(list(empty)+(empty.length>1?' have':' has')+' no spells added yet, so nothing here counts on them.')
 if(gaps.length)out.push({title:'Gaps',lines:gaps})
 return out
}

/** Reads a question such as "How can we protect our Rogue?". Returns null for anything the party page can't answer. */
export function understand(question,party){
 const q=question.toLowerCase()
 const about=party.find(m=>m.profile.name&&new RegExp('(?<![\\p{L}])'+m.profile.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}])','u').test(q))||party.find(m=>m.profile.classes.some(c=>c.class&&new RegExp('\\b'+c.class.toLowerCase()+'s?\\b').test(q)))
 const mode=/\bprepared\b/.test(q)?'ready':/\b(?:could|learn|prepare|should)\b/.test(q)?'all':undefined
 if(/\b(?:without fight|no fight|not fight|avoid (?:a )?fight|without combat|peaceful|sneak|talk our way|non-?combat|without violence)/.test(q))return {goal:'quiet',about:about?.id||'',mode}
 if(/\b(?:fly|flying|airborne|in the air|reach)\b/.test(q))return {goal:'reach',about:about?.id||'',mode}
 if(/\b(?:protect|safe|safer|alive|survive|defend|keep .* up|tougher|heal)\b/.test(q))return {goal:'protect',about:about?.id||'',mode}
 if(/\b(?:combo|combos|combination|combinations|combine|together|synerg)/.test(q))return {goal:'combos',about:about?.id||'',mode}
 if(/\b(?:hit|damage|harder|strike|attack|crit|stronger)/.test(q))return {goal:'strike',about:about?.id||'',mode}
 if(about&&/\b(?:help|works?|works? well|goes|goes well|with our|with my|support|pair)/.test(q))return {goal:'with',about:about.id,mode}
 return null
}
export const asks=[['combos','What can our party combine?'],['with','What works well with …?'],['protect','How do we protect …?'],['strike','How do we help … hit harder?'],['reach','How does … reach flying enemies?'],['quiet','What can we do without fighting?']]

/** @returns {{title:string,note:string,spells:{id:string,name:string,level:number,concentration:boolean,why:string,by:string[]}[],combos:any[]}[]} */
export function answer(party,spells,{goal,about='',mode='ready'}){
 const who=party.find(m=>m.id===about),name=who?nameOf(who):'the party'
 const section=(title,rows,combos=/** @type {any[]} */([]),note='')=>({title,note,spells:rows,combos})
 if(goal==='combos')return [section(who?'Combinations with '+name:'Combinations',[],partyCombos(party,spells,{mode,about,limit:10}))]
 if(goal==='quiet'){
  const sets=party.map(m=>repertoire(m,spells,mode)),used=new Set()
  const rows=quiet.map(effect=>section(effect,spells.filter(s=>!s.damage&&effects(s).includes(effect)&&!used.has(s.id)&&sets.some(x=>x.has(s.id))).slice(0,6).map(s=>{used.add(s.id);return {id:s.id,name:s.name,level:s.level,concentration:s.concentration,why:s.summary||'',by:party.filter((_,i)=>sets[i].has(s.id)).map(nameOf)}})))
  return [...rows.filter(r=>r.spells.length),section('Combinations',[],partyCombos(party,spells,{mode,kind:'Creative',limit:4}))].filter(r=>r.spells.length||r.combos.length)
 }
 const picked=goal==='with'?(who&&martial(who)?['strike','protect']:['protect']):[goal]
 const rows=picked.map(g=>section(g==='reach'&&who?'Get '+name+' there, or bring the enemy down':goals[g].title.replace('them',name),helpers(party,spells,g,mode,who).slice(0,12)))
 if(goal==='with')rows.unshift(section('Combinations with '+name,[],partyCombos(party,spells,{mode,about,limit:6})))
 return rows.filter(r=>r.spells.length||r.combos.length)
}
/** For Beeatrice. Classes and levels only, never names. */
export const describe=party=>party.map(m=>summary(m.profile)).filter(Boolean).join(', ')
export const averageLevel=party=>party.length?Math.round(party.reduce((n,m)=>n+totalLevel(m.profile),0)/party.length):1
