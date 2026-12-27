// What a party can do together, worked out from its members' spells. Everything is computed on the device.
import {blank,caster,normalize,summary,totalLevel} from './character.mjs'
import {slotLevel} from './request.mjs'
import {effects,targets} from './metadata.mjs'
import {findCombos} from './combos.mjs'

export const MAX_MEMBERS=8
const set=text=>new Set(text.trim().split(/\s+/))
const ids=v=>[...new Set((Array.isArray(v)?v:[]).filter(x=>typeof x==='string'&&/^[a-z0-9-]{1,128}$/.test(x)))].slice(0,400)

/** @typedef {{id:string,from:string,profile:import('./character.mjs').Character,known:string[],prepared:string[]}} Member */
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
export const nameOf=m=>m.profile.name||m.profile.classes[0].class||'Someone'
/** "Mira (Cleric 5)", or just the class when there is no name. */
export const title=m=>[m.profile.name,summary(m.profile)].filter(Boolean).join(' · ')||'New member'
const martial=m=>m.profile.classes.some(c=>['Fighter','Rogue','Monk','Barbarian','Paladin','Ranger'].includes(c.class))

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
  const {combos}=findCombos(spells,{kind,mine:sets[i],theirs:i===j?undefined:sets[j],casters:i===j?1:2,people:[nameOf(party[i]),nameOf(party[j])],limit})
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
  return [...rows.filter(r=>r.spells.length),section('Combinations',[],['Exploration','Creative'].flatMap(kind=>partyCombos(party,spells,{mode,kind,limit:4})))].filter(r=>r.spells.length||r.combos.length)
 }
 const picked=goal==='with'?(who&&martial(who)?['strike','protect']:['protect']):[goal]
 const rows=picked.map(g=>section(g==='reach'&&who?'Get '+name+' there, or bring the enemy down':goals[g].title.replace('them',name),helpers(party,spells,g,mode,who).slice(0,12)))
 if(goal==='with')rows.unshift(section('Combinations with '+name,[],partyCombos(party,spells,{mode,about,limit:6})))
 return rows.filter(r=>r.spells.length||r.combos.length)
}
/** For Beeatrice. Classes and levels only, never names. */
export const describe=party=>party.map(m=>summary(m.profile)).filter(Boolean).join(', ')
export const averageLevel=party=>party.length?Math.round(party.reduce((n,m)=>n+totalLevel(m.profile),0)/party.length):1
