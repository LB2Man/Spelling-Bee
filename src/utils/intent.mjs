// Between the two AI calls: clean what the first call understood, enforce the rules, rank candidates,
// and check the second call's reasons. No imports from the server, so both sides can share the lists.
export const classes=['Artificer','Bard','Cleric','Druid','Paladin','Ranger','Sorcerer','Warlock','Wizard']
export const schools=['Abjuration','Conjuration','Divination','Enchantment','Evocation','Illusion','Necromancy','Transmutation']
export const damageTypes=['Acid','Bludgeoning','Cold','Fire','Force','Lightning','Necrotic','Piercing','Poison','Psychic','Radiant','Slashing','Thunder']
export const castingTimes=['Action','Bonus Action','Reaction']
export const kinds=['recommend','unclear','off_topic']
export const CANDIDATES=30
export const EVIDENCE=700

const array=v=>Array.isArray(v)?v:v===undefined||v===null?[]:[v]
const whole=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max?v:undefined
const some=(v,allowed)=>array(v).filter(x=>allowed.includes(x))
const texts=(v,most,size)=>(Array.isArray(v)?v:[]).filter(x=>typeof x==='string'&&x.trim()).slice(0,most).map(x=>x.trim().slice(0,size))

/** Highest spell level a character entry can cast. Warlocks count Mystic Arcanum. */
export function slotLevel({class:name,level,third=false}){
 if(!level)return 9
 if(third)return level<3?0:Math.min(4,Math.floor((level-1)/6)+1)
 return ['Artificer','Paladin','Ranger'].includes(name)?Math.min(5,Math.ceil(level/4)):Math.min(9,Math.ceil(level/2))
}

/** Reduce the first AI reply to known fields and values. Returns null when it isn't an object. */
export function cleanIntent(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 return {
   kind:kinds.includes(raw.kind)?raw.kind:'recommend',
   message:typeof raw.message==='string'?raw.message.trim().slice(0,300):'',
   goal:typeof raw.goal==='string'?raw.goal.slice(0,300):'',
   characters:array(raw.characters).filter(c=>classes.includes(c?.class)).slice(0,4).map(c=>({class:c.class,level:whole(c.level,1,20),third:c.third===true})),
   level:whole(raw.level,1,20),
   maxSpellLevel:whole(raw.maxSpellLevel,0,9),exactSpellLevel:whole(raw.exactSpellLevel,0,9),
   damage:['required','forbidden'].includes(raw.damage)?raw.damage:undefined,
   damageTypes:some(raw.damageTypes,damageTypes),avoidDamageTypes:some(raw.avoidDamageTypes,damageTypes),
   castingTime:castingTimes.includes(raw.castingTime)?raw.castingTime:undefined,avoidCastingTimes:some(raw.avoidCastingTimes,castingTimes),
   schools:some(raw.schools,schools),avoidSchools:some(raw.avoidSchools,schools),
   book:typeof raw.book==='string'?raw.book.slice(0,100):'',
   ritual:raw.ritual===true,noConcentration:raw.noConcentration===true,noVerbal:raw.noVerbal===true,noSomatic:raw.noSomatic===true,
   noCostlyMaterials:raw.noCostlyMaterials===true,noSavingThrow:raw.noSavingThrow===true,
   ideas:texts(raw.ideas,15,60),terms:texts(raw.terms,12,40)
 }
}
