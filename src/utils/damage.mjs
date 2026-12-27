// Exact damage math for the Spell Playground. No AI and no random rolls: every number comes from adding up the
// chances of all possible dice results. A spell is read into stages, each with its own attack roll, saving throw
// or neither. What can't be calculated honestly is refused with a reason, or calculated with a note.
import {average,damageTypesOf} from './metadata.mjs'

/* ---------- Chances. A distribution is an array: index = damage, value = probability. ---------- */
const NONE=[1]
/** @param {number[]} a @param {number[]} b */
export function add(a,b){
 const out=new Array(a.length+b.length-1).fill(0)
 for(let i=0;i<a.length;i++)if(a[i])for(let j=0;j<b.length;j++)out[i+j]+=a[i]*b[j]
 return out
}
export function roll(count,sides){
 const one=[0,...new Array(sides).fill(1/sides)]
 let out=NONE
 for(let i=0;i<count;i++)out=add(out,one)
 return out
}
/** Apply a rule such as "half, rounded down" to every possible result. */
function change(d,f){
 const out=[]
 d.forEach((p,i)=>{const to=f(i);out[to]=(out[to]||0)+p})
 return Array.from(out,p=>p||0)
}
/** @param {{p:number,d:number[]}[]} parts */
function mix(parts){
 const out=[]
 for(const {p,d} of parts)if(p)d.forEach((q,i)=>{out[i]=(out[i]||0)+p*q})
 return Array.from(out,p=>p||0)
}
export const mean=d=>d.reduce((s,p,i)=>s+p*i,0)
const low=d=>Math.max(0,d.findIndex(p=>p>0)),high=d=>d.reduce((m,p,i)=>p>0?i:m,0)

/* ---------- The d20 ---------- */
/** Chance of each result from 1 to 20. @param {'normal'|'advantage'|'disadvantage'} [mode] */
export function d20(mode='normal'){
 return Array.from({length:20},(_,i)=>mode==='advantage'?(2*i+1)/400:mode==='disadvantage'?(39-2*i)/400:1/20)
}
/** A natural 20 always hits and a natural 1 always misses. */
export function hitChance(bonus,ac,mode){
 const chance=d20(mode),crit=chance[19]
 return {crit,hit:chance.reduce((s,p,i)=>s+(i===19||i>0&&i+1+bonus>=ac?p:0),0)}
}
/** Saves have no automatic success or failure. */
export const saveChance=(modifier,dc,mode)=>d20(mode).reduce((s,p,i)=>s+(i+1+modifier>=dc?p:0),0)

/* ---------- Reading a spell ---------- */
/**
 * @typedef {{dice:string,type:string,mod?:boolean}} Part
 * @typedef {{roll:'attack'|'save'|'auto'|'rider',ability?:string,parts:Part[],count?:number,half?:Part[],name?:string}} Stage
 * `half` lists what still applies, halved, after a successful save or a miss.
 * @typedef {{ok:true,stages:Stage[],notes:string[],unsure:boolean,variants:string[],usesMod:boolean,scales:'slot'|'level'|'',types:string[],each:string}} Model
 * @typedef {{ok:false,why:string}} Refusal
 */
const list=v=>Array.isArray(v)?v:v?[v]:[]
const dice=(n,sides,flat=0)=>(n?n+'d'+sides:'')+(flat?(n?' + ':'')+flat:'')
/** Cantrips grow at character levels 5, 11 and 17. */
export const tier=level=>level>=17?4:level>=11?3:level>=5?2:1

const A=(parts,more={})=>({roll:/** @type {const} */('attack'),parts,...more})
const S=(ability,parts,half=true,more={})=>({roll:/** @type {const} */('save'),ability,parts,half:half===true?parts:half||undefined,...more})
const N=(parts,more={})=>({roll:/** @type {const} */('auto'),parts,...more})
const R=(parts,more={})=>({roll:/** @type {const} */('rider'),parts,...more})
const d=(n,sides,type,flat=0,mod=false)=>({dice:dice(n,sides,flat),type,mod})

const typeless='Its damage'
/* Spells with more than one roll, several shots or a choice. `x` is the number of slot levels above the lowest. */
const special={
 'magic-missile':({x})=>({stages:[N([d(1,4,'Force',1)],{count:3+x,name:'dart'})]}),
 'scorching-ray':({x})=>({stages:[A([d(2,6,'Fire')],{count:3+x,name:'ray'})]}),
 'eldritch-blast':({t})=>({stages:[A([d(1,10,'Force')],{count:t,name:'beam'})],notes:['Agonizing Blast would add your modifier to each beam. It isn’t included.']}),
 'steel-wind-strike':()=>({stages:[A([d(6,10,'Force')])],notes:['Each target gets its own attack roll.']}),
 'chromatic-orb':({x})=>({stages:[A([d(3+x,8,'Chosen type')])],notes:['A leap to another target, when two dice match, isn’t included.']}),
 'sorcerous-burst':({t})=>({stages:[A([d(t,8,'Chosen type')])],unsure:true,notes:['Each 8 lets you roll another die. Those extra dice aren’t included, so the real average is a little higher.']}),
 'chaos-bolt':({x})=>({stages:[A([{dice:'2d8 + '+(1+x)+'d6',type:'Rolled type'}])],notes:['A leap to another target, when both d8s match, isn’t included.']}),
 'ice-knife':({x})=>({stages:[A([d(1,10,'Piercing')]),S('Dexterity',[d(2+x,6,'Cold')],false)],notes:['The Cold burst hits even if the attack misses. Creatures near the target take only that part.']}),
 'melfs-acid-arrow':({x})=>({stages:[A([d(4+x,4,'Acid'),d(2+x,4,'Acid')],{half:[d(4+x,4,'Acid')]})],notes:['Includes the later damage at the end of the target’s next turn.']}),
 'vitriolic-sphere':({x})=>({stages:[S('Dexterity',[d(10+2*x,4,'Acid'),d(5,4,'Acid')],[d(10+2*x,4,'Acid')])],notes:['Includes the later damage at the end of the target’s next turn.']}),
 'flame-strike':({x})=>({stages:[S('Dexterity',[d(5+x,6,'Fire'),d(5+x,6,'Radiant')])]}),
 'ice-storm':({x})=>({stages:[S('Dexterity',[d(2+x,10,'Bludgeoning'),d(4,6,'Cold')])]}),
 'meteor-swarm':()=>({stages:[S('Dexterity',[d(20,6,'Fire'),d(20,6,'Bludgeoning')])]}),
 'destructive-wave':()=>({stages:[S('Constitution',[d(5,6,'Thunder'),d(5,6,'Radiant or Necrotic')])]}),
 'jallarzis-storm-of-radiance':({x})=>({stages:[S('Constitution',[d(2+x,10,'Radiant'),d(2+x,10,'Thunder')])]}),
 'disintegrate':({x})=>({stages:[S('Dexterity',[d(10+3*x,6,'Force',40)],false)]}),
 'toll-the-dead':({t,v})=>({variants:['At full Hit Points','Already hurt'],stages:[S('Wisdom',[d(t,v?12:8,'Necrotic')],false)]}),
 'call-lightning':({x,v})=>({variants:['Calm weather','Existing storm'],stages:[S('Dexterity',[d(3+x+v,10,'Lightning')])]}),
 'divine-smite':({x,v})=>({variants:['Most creatures','Fiend or Undead'],stages:[R([d(2+x+v,8,'Radiant')])]}),
 'bigbys-hand':({x,v})=>({variants:['Clenched Fist','Grasping Hand crush'],stages:[v?N([d(4+2*x,6,'Bludgeoning',0,true)]):A([d(5+2*x,8,'Force')])]}),
 'witch-bolt':({x,v})=>({variants:['First hit','Later turns'],stages:[v?N([d(1,12,'Lightning')]):A([d(2+x,12,'Lightning')])]}),
 'delayed-blast-fireball':({x,v})=>({variants:['Detonated at once','After 5 turns','After 10 turns'],stages:[S('Dexterity',[d(12+x+5*v,6,'Fire')])]}),
 'storm-sphere':({x,v})=>({variants:['Inside the sphere','Lightning bolt'],stages:[v?A([d(4+x,6,'Lightning')]):S('Strength',[d(2+x,6,'Bludgeoning')],false)]}),
 'mental-prison':({v})=>({variants:['When cast','When it breaks out'],stages:[N([d(v?10:5,10,'Psychic')])],notes:['The target takes the first damage whether or not it saves.']}),
 'wall-of-ice':({x,v})=>({variants:['When it appears','Walking through the cold'],stages:[v?S('Constitution',[d(5+x,6,'Cold')]):S('Dexterity',[d(10+2*x,6,'Cold')])]}),
 'wall-of-thorns':({x})=>({stages:[S('Dexterity',[d(7+x,8,'Piercing or Slashing')])]}),
 'wall-of-light':({x,v})=>({variants:['When it appears','Ending a turn inside','Beam from the wall'],stages:[v===2?A([d(4+x,8,'Radiant')]):v?N([d(4+x,8,'Radiant')]):S('Constitution',[d(4+x,8,'Radiant')])]}),
 'wall-of-fire':({x})=>({stages:[S('Dexterity',[d(5+x,8,'Fire')])],notes:['This is the damage when the wall appears. Later damage near it needs no save.']}),
 'tsunami':({v})=>({variants:['When it appears','Caught in the moving wall'],stages:[S('Strength',[d(v?5:6,10,'Bludgeoning')],!v)]}),
 'weird':({v})=>({variants:['When cast','Later turns'],stages:[S('Wisdom',[d(v?5:10,10,'Psychic')],!v)]}),
 'immolation':({v})=>({variants:['When cast','Later turns'],stages:[S('Dexterity',[d(v?4:8,6,'Fire')],!v)]}),
 'conjure-elemental':({x,v})=>({variants:['Entering or passing by','Held, later turns'],stages:[S('Dexterity',[d((v?4:8)+x,8,'The spirit’s type')],false)]}),
 'hunger-of-hadar':({v})=>({variants:['Starting a turn inside','Ending a turn inside'],stages:[v?S('Dexterity',[d(2,6,'Acid')],false):N([d(2,6,'Cold')])],notes:['With a higher slot you choose which of the two parts gets the extra dice. They aren’t included.']}),
 'investiture-of-flame':({v})=>({variants:['Line of fire','Near your body'],stages:[v?N([d(1,10,'Fire')]):S('Dexterity',[d(4,8,'Fire')])]}),
 'maximilians-earthen-grasp':({v})=>({variants:['When grabbed','Crush'],stages:[S('Strength',[d(2,6,'Bludgeoning')],!!v)]}),
 'wrath-of-nature':({v})=>({variants:['Trees','Rock'],stages:[v?A([d(3,8,'Bludgeoning')]):S('Dexterity',[d(4,6,'Slashing')],false)]}),
 'lightning-arrow':({x})=>({stages:[A([d(4+x,8,'Lightning')],{half:[d(4+x,8,'Lightning')]}),S('Dexterity',[d(2+x,8,'Lightning')])],notes:['The attack uses your weapon’s attack modifier. The second part hits creatures within 10 feet of the target.']}),
 'spirit-shroud':({x})=>({stages:[R([d(1+Math.floor(x/2),8,'Chosen type')])]}),
 'shadow-blade':({slot})=>({stages:[A([d(slot>=7?5:slot>=5?4:slot>=3?3:2,8,'Psychic')])],notes:['It is a weapon attack. Your Strength or Dexterity modifier also adds to the damage, and it isn’t included.']}),
 'elemental-weapon':({slot})=>({stages:[R([d(slot>=7?3:slot>=5?2:1,4,'Chosen type')])]}),
 'conjure-fey':({x})=>({stages:[A([d(3+x,12,'Psychic',0,true)])]}),
 'magic-stone':()=>({stages:[A([d(1,6,'Bludgeoning',0,true)])]}),
 'heat-metal':({x})=>({stages:[N([d(2+x,8,'Fire')])],notes:['No save against the damage. The Constitution save is about dropping the object.']}),
 'spike-growth':()=>({stages:[N([d(2,4,'Piercing')])],each:'for every 5 feet moved'}),
 'bestow-curse':()=>({stages:[R([d(1,8,'Necrotic')])],notes:['Only with the option that adds damage.']}),
 'blinding-smite':({x})=>({stages:[R([d(3+x,8,'Radiant')])]}),
 'searing-smite':({x})=>({stages:[R([d(1+x,6,'Fire')])],notes:['The burning at the start of each of the target’s turns deals the same dice again.']}),
 'thunderous-smite':({x})=>({stages:[R([d(2+x,6,'Thunder')])]}),
 'wrathful-smite':({x})=>({stages:[R([d(1+x,6,'Necrotic')])]}),
 'staggering-smite':({x})=>({stages:[R([d(4+x,6,'Psychic')])]}),
 'banishing-smite':()=>({stages:[R([d(5,10,'Force')])]}),
 'booming-blade':({t,v})=>({variants:['On the hit','When it moves'],stages:[v?N([d(t,8,'Thunder')]):R(t>1?[d(t-1,8,'Thunder')]:[])]}),
 'green-flame-blade':({t})=>({stages:[N([{dice:t>1?dice(t-1,8):'0',type:'Fire',mod:true}])],notes:['This is the fire that leaps to the second creature. The weapon’s own damage isn’t included.']}),
 'holy-weapon':({v})=>({variants:['Each weapon hit','Final burst'],stages:[v?S('Constitution',[d(4,8,'Radiant')]):R([d(2,8,'Radiant')])]}),
 'fount-of-moonlight':()=>({stages:[R([d(2,6,'Radiant')])]}),
 'ensnaring-strike':({x})=>({stages:[N([d(1+x,6,'Piercing')])],each:'at the start of each turn it is held'}),
 'tashas-caustic-brew':({x})=>({stages:[N([d(2+2*x,4,'Acid')])],each:'at the start of each of its turns',notes:['Only a target that failed its Dexterity save is covered in acid.']}),
 'phantasmal-force':()=>({stages:[N([d(2,8,'Psychic')])],each:'on each of your turns',notes:['Only while the target believes a dangerous illusion.']}),
 'backlash':({x})=>({stages:[S('Constitution',[d(4+x,6,'Force')])],notes:['The damage you prevent uses the same dice plus your spellcasting modifier.']}),
 'flurry':({x})=>({stages:[A([d(3,6,'Cold')],{count:3+x,name:'ice shard'})]}),
 'spellfire-flare':({x})=>({stages:[A([d(2,10,'Radiant')],{count:1+x,name:'blast'})]}),
 'throw-glaive':({x})=>({stages:[A([d(1,8,'Slashing'),d(1+x,8,'Fire')])],notes:['Each target it bounces to gets its own attack and damage roll.']}),
 'hand-of-guldan':({v})=>({variants:['When cast','Later turns'],stages:[S('Dexterity',v?[d(1,8,'Fire'),d(1,8,'Necrotic')]:[d(2,8,'Fire'),d(2,8,'Necrotic')])]}),
 'rain-of-fire':({x})=>({stages:[S('Dexterity',[d(3+x,8,'Fire')])],notes:['The extra 1d6 on your attacks against creatures inside isn’t included.']}),
 'chaos-nova':()=>({stages:[N([d(2,6,'Force')])],notes:['The Wisdom save is only about being stunned.']}),
 'bolster-from-death':({x})=>({stages:[R([d(2+x,6,'Necrotic')])]}),
 'living-flame':()=>({stages:[A([d(2,8,'Fire')])]}),
 'rune-strike':({x,v})=>({variants:['Most creatures','Celestial'],stages:[R([d(2+x+v,8,'Necrotic')])]}),
 'moonfire':({x})=>({stages:[S('Dexterity',[d(2+x,8,'Radiant')])],notes:['The extra damage on the next hit isn’t included.']}),
 'serpent-sting':()=>({stages:[R([d(4,6,'Poison')])],notes:['Later poison damage isn’t included.']}),
 'sylunes-viper':({x})=>({stages:[A([d(1+x,6,'Force')])]}),
 'zephyr-strike':()=>({stages:[R([d(1,8,'Force')])]}),
 'breath-of-eons':()=>({stages:[R([d(1,10,'Force')])]}),
 'transmute-rock':()=>({stages:[S('Dexterity',[d(4,8,'Bludgeoning')])],notes:['Only when mud falls from a ceiling.']}),
 'whirlwind':()=>({stages:[S('Dexterity',[d(10,6,'Bludgeoning')])]}),
 'synaptic-static':()=>({stages:[S('Intelligence',[d(8,6,'Psychic')])]}),
 'symbol':()=>({stages:[S('Constitution',[d(10,10,'Necrotic')])],notes:['Only the Death symbol deals this damage.']}),
 'detonate':()=>({stages:[S('Constitution',[d(10,10,'Fire')])],notes:['This is the first target. Everyone else nearby takes the same dice with a Dexterity save.']}),
 'catapult':({x})=>({stages:[S('Dexterity',[d(3+x,8,'Bludgeoning')],false)]}),
 'ashardalons-stride':({x})=>({stages:[N([d(1+x,6,'Fire')])]}),
 'void-star':({x})=>({stages:[A([d(6+x,12,typeless)])],notes:['The delayed burst isn’t included.']}),
 'power-word-kill':()=>({stages:[N([d(12,12,'Psychic')])],notes:['A target with 100 Hit Points or fewer dies instead.']}),
}
const yours='Its damage hits the caster or a companion, not an enemy.'
const refused={
 'prismatic-spray':'A d8 decides which ray hits each target, and some rays do no damage.',
 'prismatic-wall':'Each of the seven layers has its own effect.',
 'storm-of-vengeance':'It does something different every turn.',
 'illusory-dragon':'Its damage depends on what the dragon does each turn.',
 'earthquake':'Its damage depends on fissures and falling structures.',
 'enlarge-reduce':'It changes weapon damage by 1d4 instead of dealing its own.',
 'alter-self':'It changes your unarmed strikes instead of dealing its own damage.',
 'elemental-bane':'It adds to other damage of one type.',
 'jims-magic-missile':'A single natural 1 makes every missile miss and hurts you.',
 'contact-other-plane':yours,
 'create-homunculus':yours,
 'dimension-door':yours,
 'kinetic-jaunt':yours,
 'life-transference':yours,
 'meld-into-stone':yours,
 'teleport':yours,
 'wish':yours,
 'web':'The webs do damage only when they burn.',
}
const adds=/\b(?:extra|bonus damage|on (?:\w+ )*hits?|(?:to|adds?|every|each) (?:\w+ )*hits?|triggering hit)\b/i
const halves=/\bhalf (?:as much|damage|on|the damage|of (?:it|the))|\bhalves\b|\bfor half\b|\bhalved\b|\bsuccess(?:ful)?[^.]{0,30}\bhalf\b/i
/** "4d12 plus your spellcasting ability modifier", next to this spell's own dice and nothing else's. */
const withMod=(text,dice)=>new RegExp('\\b'+dice.replace(/[+]/g,'\\+')+' plus your (?:spellcasting (?:ability )?|casting )?modifier','i').test(text)

/** How much one slot level adds. */
function growth(s){
 const t=(s.higherLevels||'').replace(/−/g,'-')
 const m=t.match(/(?:increases?|rises?) by (\d+)d(\d+) for each (?:spell )?slot level/i)||t.match(/(?:increases?|rises?) by (\d+)d(\d+) for every slot level/i)
  ||t.match(/\badd (\d+)d(\d+) (?:\w+ )?damage (?:and [^.]*)?per (?:extra )?slot level/i)||t.match(/\+(\d+)d(\d+)(?: (?:initial|extra|\w+))? damage[^.]*per extra slot level/i)||t.match(/\+(\d+)d(\d+)[^.]*per extra slot level/i)
 return m?{n:Number(m[1]),sides:Number(m[2])}:undefined
}
const firstRoll=s=>String(s.damage?.dice||'').split('/')[0].trim()
const typed=s=>{const t=damageTypesOf(s);return t.length===1?t[0]:t.length?'Chosen type':typeless}

/** Read a spell's own record. Used for everything without an entry above, and for spells the DM changed. */
function read(s,{x,t}){
 const text=s.description||'',notes=[]
 const saves=list(s.savingThrow),attacks=list(s.attack),near=(text.match(/[^.]*\d+d\d+[^.]*\./g)||[]).join(' ')
 let unsure=false,base=firstRoll(s)
 const m=base.match(/^(\d+)d(\d+)(?:\s*\+\s*(\d+))?$/)
 if(m&&!s.level&&/\blevels?\b/i.test(s.higherLevels||'')&&new RegExp('\\b'+(Number(m[1])*2)+'d'+m[2]).test(s.higherLevels))base=dice(Number(m[1])*t,Number(m[2]),Number(m[3]||0))
 else if(s.level&&x){
  const more=growth(s)
  if(more)base+=' + '+more.n*x+'d'+more.sides
  else if(s.higherLevels){notes.push('A higher slot does this instead of adding dice: '+s.higherLevels)}
 }
 if(String(s.damage.dice).includes('/')){unsure=true;notes.push('This spell lists more than one roll ('+s.damage.dice+'). Only the first is calculated.')}
 const part={dice:base,type:typed(s),mod:withMod(text,firstRoll(s))}
 let stage
 if(attacks.length){stage=A([part]);if(saves.length){unsure=true;notes.push('It also has a saving throw, which isn’t part of this calculation.')}}
 else if(adds.test(near)&&!/failed save|failure|fails?\b|half/i.test(near))stage=R([part])
 else if(saves.length){
  stage=S(saves[0],[part],halves.test(text))
  if(!stage.half&&!/fail|succe|must|require|\bor\b/i.test(near)){unsure=true;notes.push('The text doesn’t say what a successful save does. No damage is assumed.')}
  if(saves.length>1){unsure=true;notes.push('It names several saves. The first one, '+saves[0]+', is used.')}
 }else stage=N([part])
 return {stages:[stage],notes,unsure}
}

/**
 * How a spell deals damage at a given slot and character level.
 * @param {any} s @param {{slot?:number,level?:number,variant?:number}} [at] @returns {Model|Refusal}
 */
export function model(s,{slot=s.level,level=1,variant=0}={}){
 if(!s.damage?.dice)return {ok:false,why:'This spell has no damage roll in its record.'}
 const own=s.source!=='Homebrew'&&!s.modified,first=firstRoll(s)
 if(own&&s.id in refused&&refused[s.id])return {ok:false,why:refused[s.id]}
 if(average(first)===undefined)return {ok:false,why:'Its damage is written in a way the calculator can’t read: '+s.damage.dice+'.'}
 const x=Math.max(0,Math.max(slot,s.level)-s.level),t=tier(level),known=own&&special[s.id]
 const made=known?known({x,t,v:variant,slot:Math.max(slot,s.level)}):read(s,{x,t})
 const stages=/** @type {Stage[]} */(made.stages),notes=[...(made.notes||[])]
 if(!own)notes.push('This spell was changed or written by a DM. The calculation uses its record and may miss exceptions in the text.')
 else if(!known&&s.content!=='SRD 5.2.1')notes.push('Read from a summary of this spell. Check the full rules for exceptions.')
 if(stages.some(g=>g.roll==='rider'))notes.push('These dice are added to another attack that hits. That attack’s own damage and chance to hit aren’t included.')
 const each=made.each||(!/^instant/i.test(s.duration)&&stages.some(g=>g.roll!=='rider')&&!made.variants?'each time it applies':'')
 return {ok:true,stages,notes,unsure:!!made.unsure||!own,variants:made.variants||[],usesMod:stages.some(g=>g.parts.some(p=>p.mod)),
  scales:s.level?'slot':'level',types:[...new Set(stages.flatMap(g=>g.parts.map(p=>p.type)))],each}
}

/* ---------- Results ---------- */
/**
 * @typedef {'normal'|'resistant'|'vulnerable'|'immune'} Defense
 * @typedef {{attack?:number,dc?:number,ac?:number,save?:number,mod?:number,roll?:'normal'|'advantage'|'disadvantage',defenses?:Record<string,Defense>}} Against
 */
const defend={normal:n=>n,resistant:n=>Math.floor(n/2),vulnerable:n=>n*2,immune:()=>0}
function part(p,{mod=0,crit=false,half=false,defenses={},raw=false}){
 let out=NONE
 for(const [,n,sides,flat] of p.dice.matchAll(/(\d+)d(\d+)|(\d+)/g))out=add(out,flat?[...new Array(Number(flat)).fill(0),1]:roll(Number(n)*(crit?2:1),Number(sides)))
 // A negative modifier lowers the damage, but never below zero.
 if(p.mod&&mod)out=change(out,n=>Math.max(0,n+mod))
 if(raw)return out
 // Half first, then Resistance or Vulnerability, each rounded down for its own damage type.
 return change(out,n=>defend[defenses[p.type]||'normal'](half?Math.floor(n/2):n))
}
const all=(parts,how)=>parts.reduce((sum,p)=>add(sum,part(p,how)),NONE)

/** @param {Model} m @param {Against} against */
export function calculate(m,against={}){
 const {attack=5,dc=13,ac=15,save=2,mod=3,roll:mode='normal',defenses={}}=against,how={mod,defenses}
 let total=NONE,lands=NONE,critical=NONE,raw=0,hit,crit,fails
 for(const g of m.stages){
  const full=all(g.parts,how),half=g.half?all(g.half,{...how,half:true}):NONE,big=g.roll==='attack'?all(g.parts,{...how,crit:true}):full
  let one=full
  if(g.roll==='attack'){
   const c=hitChance(attack,ac,mode)
   hit=c.hit;crit=c.crit
   one=mix([{p:c.crit,d:big},{p:c.hit-c.crit,d:full},{p:1-c.hit,d:half}])
  }else if(g.roll==='save'){
   // With an attack in the same spell, Advantage belongs to the attack.
   const made=saveChance(save,dc,m.stages.some(o=>o.roll==='attack')?'normal':mode)
   fails=1-made
   one=mix([{p:fails,d:full},{p:made,d:half}])
  }
  for(let i=0;i<(g.count||1);i++){total=add(total,one);lands=add(lands,full);critical=add(critical,big)}
  raw+=mean(all(g.parts,{mod,raw:true}))*(g.count||1)
 }
 return {expected:mean(total),distribution:total,min:low(lands),max:high(lands),lands:mean(lands),dice:raw,critMax:crit===undefined?undefined:high(critical),critMean:crit===undefined?undefined:mean(critical),hit,crit,fails,
  nothing:total[0]||0}
}
export const highestSlot=9
/** Expected damage at every slot, or at every step a cantrip grows. */
export function growthTable(s,against,at={}){
 const steps=s.level?Array.from({length:highestSlot-s.level+1},(_,i)=>s.level+i):[1,5,11,17]
 return steps.map(n=>{const m=model(s,{...at,...(s.level?{slot:n}:{level:n})});return {at:n,expected:m.ok?calculate(m,against).expected:0}})
}
