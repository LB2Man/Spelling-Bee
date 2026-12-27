// The character profile: one versioned shape for Beeatrice today and a character sheet later. Spells the
// character knows live in a linked spellbook, so nothing is stored twice.
import {classes as spellClasses} from './request.mjs'

export const VERSION=1
export const abilities=['str','dex','con','int','wis','cha']
export const allClasses=[...spellClasses,'Fighter','Rogue','Monk','Barbarian'].sort()
const castsWith={Artificer:'int',Wizard:'int',Fighter:'int',Rogue:'int',Cleric:'wis',Druid:'wis',Ranger:'wis',Monk:'wis',Bard:'cha',Sorcerer:'cha',Warlock:'cha',Paladin:'cha'}

/** @typedef {{version:number,id:string,name:string,species:string,classes:{class:string,level:number,subclass:string}[],abilities:Record<string,number|undefined>,spellAbility:string,attackBonus?:number,saveDC?:number,feats:string,features:string,equipment:string,backstory:string,personality:string,preferences:string,bookId:string,updated:number}} Character */
/** @returns {Character} */
export const blank=(id='')=>({version:VERSION,id,name:'',species:'',classes:[{class:'',level:1,subclass:''}],abilities:{},spellAbility:'',attackBonus:undefined,saveDC:undefined,feats:'',features:'',equipment:'',backstory:'',personality:'',preferences:'',bookId:'',updated:0})

export const short=(v,max)=>typeof v==='string'?v.trim().slice(0,max):''
export const whole=(v,min,max)=>{const n=v===''||v==null?NaN:Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:undefined}
export const longFields={feats:1000,features:3000,equipment:2000,backstory:20000,personality:3000,preferences:1000}
/** Keep only known fields with sensible values. Every stored or imported profile passes through here. */
export function normalize(data,id=data?.id){
 const out=blank(typeof id==='string'&&/^[\w-]{1,128}$/.test(id)?id:'')
 if(!data||typeof data!=='object')return out
 out.name=short(data.name,60);out.species=short(data.species,60);out.bookId=short(data.bookId,128)
 const rows=(Array.isArray(data.classes)?data.classes:[]).slice(0,5).map(c=>({class:allClasses.includes(c?.class)?c.class:'',level:whole(c?.level,1,20)??1,subclass:short(c?.subclass,60)}))
 // A character has at most 20 levels in total.
 let left=20
 out.classes=rows.filter((c,i)=>rows.findIndex(r=>r.class===c.class)===i&&left>0).map(c=>{const level=Math.min(c.level,left);left-=level;return {...c,level}})
 if(!out.classes.length)out.classes=[{class:'',level:1,subclass:''}]
 for(const a of abilities)out.abilities[a]=whole(data.abilities?.[a],1,30)
 out.spellAbility=abilities.includes(data.spellAbility)?data.spellAbility:''
 out.attackBonus=whole(data.attackBonus,-5,30);out.saveDC=whole(data.saveDC,1,40)
 for(const [f,max] of Object.entries(longFields))out[f]=short(data[f],max)
 out.updated=whole(data.updated,0,1e15)??0
 return out
}
export const serialize=c=>JSON.stringify({format:'spelling-bee-character',version:VERSION,character:{...normalize(c),bookId:''}},null,2)
export function importCharacter(text,id){
 const data=JSON.parse(text)
 if(data?.format!=='spelling-bee-character'||!(data.version<=VERSION))throw Error('Expected a character exported from Spelling Bee.')
 return normalize(data.character,id)
}
export const totalLevel=c=>c.classes.reduce((n,r)=>n+(r.class?r.level:0),0)
export const summary=c=>c.classes.filter(r=>r.class).map(r=>(r.subclass?r.subclass+' ':'')+r.class+' '+r.level).join(' / ')
const mod=score=>score===undefined?undefined:Math.floor((score-10)/2)
/** Spell numbers worked out from the sheet. A value the player typed always wins. */
export function spellNumbers(c){
 const ability=c.spellAbility||castsWith[c.classes[0]?.class]||'',bonus=Math.ceil(Math.max(1,totalLevel(c))/4)+1,m=mod(c.abilities[ability])
 return {ability,proficiency:bonus,attack:c.attackBonus??(m===undefined?undefined:bonus+m),dc:c.saveDC??(m===undefined?undefined:8+bonus+m)}
}
export const simple=t=>t.toLowerCase().replace(/[^a-z]+/g,' ').trim()
/** The profile as the request reader sees it. Subclasses are matched to the catalog's own names. */
export function caster(c,spells){
 const entries=[...new Set(spells.flatMap(s=>s.subclasses||[]))]
 return c.classes.filter(r=>r.class).map(r=>{
   const third={'eldritch knight':'Wizard','arcane trickster':'Wizard','warrior of the mystic arts':'Sorcerer'}[simple(r.subclass)]
   const subclass=r.subclass&&entries.find(e=>e.startsWith(r.class+' · ')&&(simple(e.split(' · ')[1]).includes(simple(r.subclass))||simple(r.subclass).includes(simple(e.split(' · ')[1]))))
   return {class:r.class,level:r.level,...(subclass&&{subclass}),...(third&&{third:true,list:third,subclass:subclass||r.class+' · '+r.subclass})}
 })
}
/** What the character is like, for themes. Rules details stay out. */
export const story=c=>[c.backstory,c.personality,c.preferences].filter(Boolean).join('\n')
