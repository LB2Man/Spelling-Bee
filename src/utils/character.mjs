// The character profile: one versioned shape for Beeatrice today and a character sheet later. Spells the
// character knows live in a linked spellbook, so nothing is stored twice.
import {classes as spellClasses,readCharacters} from './request.mjs'

export const VERSION=1
export const abilities=['str','dex','con','int','wis','cha']
const abilityNames={str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'}
export const allClasses=[...spellClasses,'Fighter','Rogue','Monk','Barbarian'].sort()
const castsWith={Artificer:'int',Wizard:'int',Fighter:'int',Rogue:'int',Cleric:'wis',Druid:'wis',Ranger:'wis',Monk:'wis',Bard:'cha',Sorcerer:'cha',Warlock:'cha',Paladin:'cha'}
const species=['Aarakocra','Aasimar','Bugbear','Centaur','Changeling','Dhampir','Dragonborn','Drow','Dwarf','Eladrin','Elf','Fairy','Firbolg','Genasi','Giff','Githyanki','Githzerai','Gnome','Goblin','Goliath','Half-Elf','Half-Orc','Halfling','Harengon','Hobgoblin','Human','Kalashtar','Kenku','Kobold','Leonin','Lizardfolk','Loxodon','Minotaur','Orc','Owlin','Satyr','Shifter','Tabaxi','Tiefling','Tortle','Triton','Warforged','Yuan-ti']

/** @typedef {{version:number,id:string,name:string,species:string,classes:{class:string,level:number,subclass:string}[],abilities:Record<string,number|undefined>,spellAbility:string,attackBonus?:number,saveDC?:number,feats:string,features:string,equipment:string,backstory:string,personality:string,preferences:string,bookId:string,updated:number}} Character */
/** @returns {Character} */
export const blank=(id='')=>({version:VERSION,id,name:'',species:'',classes:[{class:'',level:1,subclass:''}],abilities:{},spellAbility:'',attackBonus:undefined,saveDC:undefined,feats:'',features:'',equipment:'',backstory:'',personality:'',preferences:'',bookId:'',updated:0})

const short=(v,max)=>typeof v==='string'?v.trim().slice(0,max):''
const whole=(v,min,max)=>{const n=v===''||v==null?NaN:Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:undefined}
const longFields={feats:1000,features:3000,equipment:2000,backstory:20000,personality:3000,preferences:1000}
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
const simple=t=>t.toLowerCase().replace(/[^a-z]+/g,' ').trim()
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

const take=(text,labels,max=1200)=>{
 const m=text.match(new RegExp('(?:^|\\n)\\s*(?:'+labels+')\\s*[:\\n]\\s*([\\s\\S]{2,'+max+'}?)(?=\\n\\s*\\n|\\n\\s*[A-Z][A-Za-z &/]{2,28}:|$)','i'))
 return m?m[1].trim():''
}
const pickField=(fields,...patterns)=>{for(const p of patterns){const key=Object.keys(fields).find(k=>p.test(k.trim())&&String(fields[k]).trim());if(key)return String(fields[key]).trim()}return ''}
/**
 * A first draft of a profile from a document. Form fields of a fillable sheet are the most reliable, then
 * labelled lines, then prose. The player always reviews it before it is saved.
 */
export function extract(text,fields={},spells=/** @type {any[]} */([])){
 const c=blank(),found=[]
 const set=(name,value)=>{if(value!==undefined&&value!==''){c[name]=value;found.push(name)}}
 const line=(labels)=>text.match(new RegExp('(?:^|\\n)\\s*(?:'+labels+')\\s*[:\\-–]\\s*([^\\n]{1,80})','i'))?.[1].trim()||''
 set('name',short(pickField(fields,/^character ?name/i,/^name$/i)||line('character name|name').split(/[.,;(|]\s/)[0]||text.match(/\b(?:my name is|named|called) ([A-Z][\w'’-]+(?: [A-Z][\w'’-]+)?)/)?.[1],60))
 const race=pickField(fields,/^(race|species)\b/i)||line('race|species')
 set('species',short(race,60)||species.find(s=>new RegExp('\\b'+s+'\\b','i').test(text))||'')
 const level=pickField(fields,/^class ?(?:&|and|\/)? ?level/i,/^class/i)||line('class(?:es)?(?: ?(?:&|and|/) ?levels?)?')
 const total=whole(pickField(fields,/^(?:character )?level$/i)||line('level').match(/^\d+/)?.[0],1,20)
 let rows=[...level.matchAll(/([A-Za-z]+)\D{0,4}(\d{1,2})?/g)].map(m=>({class:allClasses.find(k=>k.toLowerCase()===m[1].toLowerCase()),level:whole(m[2],1,20)})).filter(r=>r.class)
 if(!rows.length)rows=readCharacters(text.slice(0,6000),spells).characters.map(r=>({class:r.class,level:r.level,subclass:r.subclass?.split(' · ')[1]}))
 if(rows.length){
   const entries=[...new Set(spells.flatMap(s=>s.subclasses||[]))],lower=' '+simple(text)+' '
   c.classes=rows.slice(0,5).map(r=>({class:r.class,level:r.level||(rows.length===1&&total)||1,subclass:r.subclass||line('subclass|archetype')||known(r.class,lower)||entries.find(e=>e.startsWith(r.class+' · ')&&lower.includes(' '+simple(e.split(' · ')[1])+' '))?.split(' · ')[1]||''}))
   found.push('classes')
 }
 for(const a of abilities){
   const n=whole(pickField(fields,new RegExp('^'+a+'(?:ength|terity|stitution|elligence|dom|risma)?(?: score)?$','i'))||text.match(new RegExp('\\b(?:'+a+'|'+abilityNames[a]+')\\b\\s*(?:score)?\\s*[:=]?\\s*(\\d{1,2})\\b','i'))?.[1],1,30)
   if(n!==undefined){c.abilities[a]=n;if(!found.includes('abilities'))found.push('abilities')}
 }
 set('saveDC',whole(pickField(fields,/spell ?save ?dc/i)||text.match(/spell save dc\s*[:=]?\s*(\d{1,2})/i)?.[1],1,40))
 set('attackBonus',whole((pickField(fields,/spell ?(?:atk|attack) ?bonus/i)||text.match(/spell attack(?: bonus| modifier)?\s*[:=]?\s*\+?(\d{1,2})/i)?.[1]||'').replace('+',''),-5,30))
 for(const [name,labels,pattern] of /** @type {[string,string,RegExp][]} */([['feats','feats?',/^feats?/i],['features','(?:class )?features(?: (?:&|and) traits)?',/^feat\+?traits|^features/i],['equipment','equipment|inventory',/^equipment/i],['personality','personality(?: traits?)?',/^personality/i],['backstory','(?:character )?(?:backstory|background story|history)',/^backstory/i]]))
   set(name,short(pickField(fields,pattern)||take(text,labels,longFields[name]),longFields[name]))
 // Prose without any labels is a backstory.
 if(!c.backstory&&text.trim().length>80&&!found.includes('abilities'))set('backstory',short(text,longFields.backstory))
 const plain=' '+simple(text+' '+Object.values(fields).join(' '))+' '
 // Short everyday words such as "light" or "aid" need a labelled spell list to count.
 const list=simple(Object.entries(fields).filter(([k])=>/^spells?\b/i.test(k)).map(([,v])=>v).join(' | ')+' '+take(text,'(?:known |prepared )?(?:spells|cantrips)(?: known| prepared)?',3000))
 const spellIds=spells.filter(s=>{const n=' '+simple(s.name)+' ';return (' '+list+' ').includes(n)||s.name.includes(' ')&&plain.includes(n)}).map(s=>s.id)
 return {character:c,found,spellIds}
}
const wellKnown={Wizard:['Bladesinger','Bladesinging','Chronurgy','Graviturgy','Order of Scribes','War Magic'],Rogue:['Assassin','Thief','Swashbuckler','Mastermind','Soulknife','Phantom','Scout'],Fighter:['Champion','Battle Master','Echo Knight','Samurai','Cavalier','Rune Knight'],Bard:['College of Swords','College of Valor','College of Glamour','College of Whispers']}
const known=(name,lower)=>(wellKnown[name]||[]).find(s=>lower.includes(' '+simple(s)+' '))||''
