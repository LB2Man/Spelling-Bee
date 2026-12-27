// Facts about a spell that filters, comparison and combinations share. Everything here is read from the spell's
// own record. What the record doesn't say stays unknown instead of being guessed.
import {roles} from './search.mjs'

const list=v=>Array.isArray(v)?v:v?[v]:[]
const roleNames={D:'Damage',H:'Healing',P:'Protection',B:'Buff',W:'Debuff',T:'Teleportation',S:'Summoning',X:'Transformation',C:'Crowd control',E:'Detection',M:'Movement',K:'Communication',R:'Exploration',U:'Utility'}
export const effectNames=Object.values(roleNames)
/** What a spell does. A spell the DM changed keeps only what its own fields prove. */
export function effects(s){
 const out=new Set([...roles(s)].map(r=>roleNames[r]))
 if(s.damage)out.add('Damage')
 if(s.healing)out.add('Healing')
 if(s.summons)out.add('Summoning')
 return [...out]
}

export const shapes=['Cone','Cube','Cylinder','Emanation','Line','Radius','Sphere','Square','Wall']
/** Area shapes, from the area field or from a measured area in the rules text. */
export function areaShapes(s){
 const field=s.areaOfEffect||'',text=field||[...(s.description||'').matchAll(/\d+[- ](?:foot|feet)(?:[- ](?:radius|long|wide|high|tall|square))*[ ,-]*(?:cone|cube|cylinder|emanation|line|sphere|square)/gi)].map(m=>m[0]).join(' ')
 const found=shapes.filter(n=>new RegExp('\\b'+n,'i').test(text))
 if(/^Wall of |^Wind Wall$/.test(s.name))found.push('Wall')
 // "20-foot-radius Sphere" is a sphere. Radius stands alone only when no shape is named.
 return [...new Set(found.length>1?found.filter(n=>n!=='Radius'):found)]
}

const many='(?:two|three|four|five|six|seven|eight|nine|ten|twelve|\\d+)'
const crowd=new RegExp('\\b(?:each|every|all|any number of|several|(?:up to )?'+many+'|chosen|selected|creatures of your choice) (?:other |willing |visible |friendly |hostile |chosen |selected |different |of the )*(?:creatures|creature in|creature within|creature that|targets|allies|humanoids|beasts|enemies|people|companions)','i')
export const targetNames=['Self','Ally','Enemy','Object','Multiple creatures']
/** Who or what a spell is aimed at, as far as its text says. Empty when the text doesn't make it clear. */
export function targets(s){
 const text=s.description||'',out=[]
 const hostile=!!(s.damage||s.savingThrow?.length||s.attack?.length)||/\b(?:enem(?:y|ies)|hostile)\b/i.test(text)
 if(s.range==='Self'&&!s.areaOfEffect&&!crowd.test(text))out.push('Self')
 if(s.healing||/\b(?:willing|friendly|all(?:y|ies)|companions?)\b/i.test(text)||s.range==='Touch'&&!hostile&&/\bcreature\b/i.test(text))out.push('Ally')
 if(hostile)out.push('Enemy')
 if(/\b(?:an?|one|the|nonmagical|unattended|touched|chosen|Tiny|Small|Medium|Large) (?:\w+ )?objects?\b|\bobjects? (?:you|that|within|of)\b|\b(?:weapon|corpse|door|lock) you touch/i.test(text))out.push('Object')
 if(crowd.test(text)||areaShapes(s).length&&hostile)out.push('Multiple creatures')
 return out
}

/** Average of a dice expression such as "8d6", "2d8 + 1d6" or "4d4+4". Undefined when it isn't one roll. */
export function average(dice){
 const text=String(dice||'').replace(/\s+/g,'').replace(/−|–/g,'-')
 if(!/^[+-]?(?:\d*d\d+|\d+)(?:[+-](?:\d*d\d+|\d+))*$/i.test(text)||!/d/i.test(text))return undefined
 return [...text.matchAll(/([+-]?)(?:(\d*)d(\d+)|(\d+))/gi)].reduce((sum,[,sign,n,sides,flat])=>sum+(sign==='-'?-1:1)*(flat?Number(flat):(Number(n)||1)*(Number(sides)+1)/2),0)
}
/** Average damage of the first listed roll at the lowest slot. Several rolls separated by "/" are alternatives. */
export const averageDamage=s=>average(String(s.damage?.dice||'').split('/')[0])
/** Feet for a measured range. Self, Touch, Sight and Unlimited have none. */
export function feet(s){
 const m=String(s.range).match(/^([\d,.]+)\s*(feet|foot|ft|miles?)/i)
 return m?Number(m[1].replace(/,/g,''))*(/mile/i.test(m[2])?5280:1):undefined
}
export const improves=s=>!!(s.scalable||s.higherLevels)
export const damageTypesOf=s=>list(s.damage?.type)
