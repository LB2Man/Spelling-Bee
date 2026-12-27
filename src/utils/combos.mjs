// Which spells work together, and why. Every combination comes from a named rule below, checked against the
// spells' own records: who concentrates, what each casting takes, how long the first spell lasts and what the
// second one needs. No AI is involved, so the same spells always give the same answer.
import {average,damageTypesOf} from './metadata.mjs'
import {isCore} from './search.mjs'

const list=v=>Array.isArray(v)?v:v?[v]:[]
export const kinds=['Damage','Defense','Control','Exploration','Creative']
const set=text=>new Set(text.trim().split(/\s+/))

/* What a spell brings. Library spells are listed by hand after reading their text. A spell that a DM changed or
   wrote counts only while its text still says so. */
const traits={
 // A lasting area that hurts whoever enters it or is moved into it.
 entered:{ids:set('spike-growth cloud-of-daggers moonbeam wall-of-fire spirit-guardians create-bonfire blade-barrier cloudkill incendiary-cloud insect-plague sickening-radiance wall-of-thorns conjure-animals evards-black-tentacles'),
  text:/\b(?:enters?|entering|moves? (?:into|within|through))\b/i,also:s=>s.damage&&!/^instant/i.test(s.duration)},
 // A lasting area that hurts whoever starts or ends a turn there.
 stayed:{ids:set('cloud-of-daggers moonbeam wall-of-fire spirit-guardians create-bonfire blade-barrier cloudkill incendiary-cloud insect-plague sickening-radiance wall-of-thorns conjure-animals dawn maelstrom flaming-sphere storm-sphere hunger-of-hadar'),
  text:/\b(?:starts?|ends?|ending|starting) (?:its|their|a) turns?\b/i,also:s=>s.damage&&!/^instant/i.test(s.duration)},
 // Moves a creature against its will, away from the caster.
 pushes:{ids:set('thunderwave gust gust-of-wind pulse-wave telekinesis bigbys-hand'),text:/\bpush/i,also:()=>true},
 // The same, toward the caster or a chosen point.
 pulls:{ids:set('thorn-whip lightning-lure grasping-vine pulse-wave gravity-sinkhole death-grip telekinesis'),text:/\bpull|\bdrag/i,also:()=>true},
 // The target can't leave.
 holds:{ids:set('web entangle ensnaring-strike hold-person hold-monster maximilians-earthen-grasp evards-black-tentacles telekinesis bigbys-hand grasping-vine'),
  text:/\b(?:restrained|paralyzed|grappled)\b/i,also:s=>s.savingThrow?.length||s.attack?.length},
 // Every attack against the target has Advantage.
 exposes:{ids:set('faerie-fire guiding-bolt blindness-deafness hold-person hold-monster web entangle ensnaring-strike maximilians-earthen-grasp power-word-stun'),
  text:/\badvantage\b|\b(?:restrained|paralyzed|stunned|blinded)\b/i,also:s=>s.savingThrow?.length||s.attack?.length},
 // The target fails Strength and Dexterity saves.
 helpless:{ids:set('hold-person hold-monster power-word-stun'),text:/\b(?:paralyzed|stunned)\b/i,also:s=>s.savingThrow?.length},
 // The target has Disadvantage on Dexterity saves, or a penalty to them.
 clumsy:{ids:set('web entangle ensnaring-strike maximilians-earthen-grasp slow'),text:/\brestrained\b|dexterity sav/i,also:s=>s.savingThrow?.length},
 // The target has a penalty to its next save, or to all of them.
 weakens:{ids:set('mind-sliver bane'),text:/subtract/i,also:s=>s.savingThrow?.length},
 // Extra damage each time one of the caster's attacks hits.
 perHit:{ids:set('hex hunters-mark spirit-shroud conjure-minor-elementals'),text:/\bextra\b[^.]*\bdamage\b|\bdeal \d+d\d+ extra\b/i,also:s=>s.concentration},
 // Several attack rolls in one casting.
 volley:{ids:set('scorching-ray eldritch-blast'),text:/\b(?:three|two|four|each) (?:fiery )?(?:rays?|beams?|bolts?)\b|\bbeams?\b/i,also:s=>s.attack?.length},
 // Nothing gets in or out.
 seals:{ids:set('wall-of-force forcecage'),text:/\bcan(?:’|')?t (?:leave|pass)|nothing can physically pass/i,also:()=>true},
 slows:{ids:set('plant-growth slow'),text:/spend \d+ feet of movement|speed is halved/i,also:()=>true},
}
const library=s=>s.source!=='Homebrew'&&!s.modified
export function has(s,name){
 const t=traits[name]
 return library(s)?t.ids.has(s.id):t.text.test(s.description||'')&&!!t.also(s)
}
const windy=s=>/\bstrong wind\b/i.test(s.description)
const burns=s=>damageTypesOf(s).includes('Fire')
const flammable=s=>s.id==='web'&&/flammable/i.test(s.description)
const instant=s=>/^instant/i.test(s.duration)
const rolls=s=>average(String(s.damage?.dice||'').split('/')[0])||0
/** Damage once, on a save against one of the given abilities. */
const saveDamage=(s,abilities)=>!!s.damage&&instant(s)&&list(s.savingThrow).some(a=>abilities.includes(a))&&rolls(s)>0
const attack=s=>!!s.attack?.length&&instant(s)&&rolls(s)>0
const said=s=>s.damage?.dice?s.damage.dice.split('/')[0].trim()+(damageTypesOf(s).length===1?' '+damageTypesOf(s)[0]:''):''

/** @typedef {{id:string,kind:string,weight:number,first:(s:any)=>boolean,second:(s:any)=>boolean,fits?:(a:any,b:any,two:boolean)=>boolean,benefit:(a:any,b:any)=>string,rules:string[],limits?:(a:any,b:any,two:boolean)=>string[],dm?:(a:any,b:any)=>string}} Recipe */
/** @type {Recipe[]} */
export const recipes=[
 {id:'push',kind:'Damage',weight:9,first:s=>has(s,'entered'),second:s=>has(s,'pushes')||has(s,'pulls')||s.id==='eldritch-blast'&&library(s),
  // Pushing a creature away from yourself can't put it into an area around you.
  fits:(a,b,two)=>!(windy(a)&&/wind|gust/i.test(b.name))&&!(a.range==='Self'&&!two&&!has(b,'pulls')),
  benefit:(a,b)=>b.name+' forces a creature into '+a.name+(a.id==='spike-growth'?', which deals '+said(a)+' damage for every 5 feet it is moved.':', which deals '+(said(a)||'its')+' damage when it enters.'),
  rules:['Being moved against its will still counts as entering an area.'],
  limits:(a,b)=>[a.id!=='spike-growth'&&'The area hurts a creature only once per turn, so moving it in and out again adds nothing.',b.id==='gust'&&'Gust moves only a Medium or smaller creature, and only 5 feet.',b.id==='eldritch-blast'&&'It needs the Warlock’s Repelling Blast invocation. Without it, Eldritch Blast doesn’t push.']},
 {id:'hold',kind:'Damage',weight:8,first:s=>has(s,'holds'),second:s=>has(s,'stayed'),
  fits:(a,b)=>!(flammable(a)&&burns(b)),
  benefit:(a,b)=>'A creature held by '+a.name+' can’t walk out of '+b.name+', so it takes '+(said(b)||'the')+' damage turn after turn.',
  rules:['Restrained, Grappled and Paralyzed creatures have a Speed of 0.']},
 {id:'seal',kind:'Control',weight:7,first:s=>has(s,'stayed'),second:s=>has(s,'seals'),
  fits:a=>a.range!=='Self',
  benefit:(a,b)=>b.name+' locks enemies in with '+a.name+', which deals '+(said(a)||'its')+' damage every turn.',
  rules:['An area effect needs a clear path from its point of origin, so the damaging spell has to start inside.'],
  limits:(a,b)=>['Creatures that teleport can still get out'+(b.id==='forcecage'?' if they pass a Charisma save.':'.')],
  dm:()=>'Placing one area exactly inside the other. Agree on it first.'},
 {id:'fire-web',kind:'Damage',weight:6,first:flammable,second:s=>burns(s)&&instant(s)&&(!!s.attack?.length||!!s.areaOfEffect),
  benefit:(a,b)=>b.name+' sets the webs on fire. Whoever starts a turn in the burning webs takes 2d4 Fire damage on top.',
  rules:['Each 5-foot cube of webs exposed to fire burns away in 1 round.'],
  limits:()=>['The fire destroys the webs, so nobody stays Restrained for long.']},
 {id:'helpless-save',kind:'Damage',weight:9,first:s=>has(s,'helpless'),second:s=>saveDamage(s,['Dexterity','Strength']),
  benefit:(a,b)=>'A creature that failed against '+a.name+' automatically fails the save against '+b.name+' and takes the full '+said(b)+'.',
  rules:['Paralyzed and Stunned creatures automatically fail Strength and Dexterity saves.']},
 {id:'helpless-hit',kind:'Damage',weight:8,first:s=>has(s,'helpless'),second:attack,
  benefit:(a,b)=>'Attacks against the target have Advantage, so '+b.name+' ('+said(b)+') is far more likely to hit.'+(a.id.startsWith('hold')?' A hit from within 5 feet is a Critical Hit.':''),
  rules:['A hit from within 5 feet against a Paralyzed creature is always a Critical Hit. A Stunned creature only grants Advantage.'],
  limits:(a,b)=>[list(b.attack).includes('Ranged')&&'A ranged attack from within 5 feet of an enemy that can act has Disadvantage, which cancels the Advantage. An Incapacitated target doesn’t cause that, but its friends do.']},
 {id:'beacon',kind:'Damage',weight:7,first:s=>has(s,'exposes')&&!has(s,'helpless'),second:s=>attack(s),
  fits:(a,b)=>a.id!==b.id&&!(flammable(a)&&burns(b)),
  benefit:(a,b)=>a.name+' gives '+(a.id==='guiding-bolt'?'the next attack':'attacks')+' against the target Advantage, which '+(has(b,'volley')&&a.id!=='guiding-bolt'?'helps every attack roll of '+b.name:'makes '+b.name+' more likely to hit')+'.',
  rules:['Advantage means rolling two d20s and using the higher one.'],
  limits:a=>[a.id==='guiding-bolt'&&'Only one attack benefits, and it has to come before the end of the caster’s next turn.']},
 {id:'clumsy',kind:'Damage',weight:7,first:s=>has(s,'clumsy'),second:s=>saveDamage(s,['Dexterity']),
  fits:(a,b)=>!(flammable(a)&&burns(b)),
  benefit:(a,b)=>(a.id==='slow'?'Slowed targets have −2 on':'Restrained targets have Disadvantage on')+' the Dexterity save against '+b.name+' ('+said(b)+').',
  rules:['The Restrained condition gives Disadvantage on Dexterity saves.']},
 {id:'weaken',kind:'Control',weight:6,first:s=>has(s,'weakens'),second:s=>!!s.savingThrow?.length&&s.level>0&&(saveDamage(s,list(s.savingThrow))&&rolls(s)>=18||['hold-person','hold-monster','hypnotic-pattern','slow','blindness-deafness','fear','banishment','polymorph','suggestion','command','tashas-hideous-laughter','confusion'].includes(s.id)),
  benefit:(a,b)=>'The target subtracts 1d4 from its save against '+b.name+', 2.5 on average.',
  rules:['Penalties from different spells add up. The same spell twice doesn’t.'],
  limits:a=>[a.id==='mind-sliver'&&'Only the next save counts, whatever it is for, and only until the end of the caster’s next turn.']},
 {id:'per-hit',kind:'Damage',weight:9,first:s=>has(s,'perHit'),second:s=>has(s,'volley'),
  fits:(a,b,two)=>!two,
  benefit:(a,b)=>'Every ray or beam of '+b.name+' that hits adds '+(a.damage?.dice||'the extra damage')+' from '+a.name+'.',
  rules:['Each ray or beam is its own attack roll.'],
  limits:(a,b)=>[a.id==='spirit-shroud'&&'The target has to be within 10 feet of you.',a.id==='conjure-minor-elementals'&&'The target has to be within 15 feet of you.',b.id==='eldritch-blast'&&'Eldritch Blast has one beam until character level 5.']},
 {id:'mire',kind:'Control',weight:7,first:s=>s.id==='plant-growth',second:s=>s.id!=='plant-growth'&&has(s,'stayed')&&s.range!=='Self'||s.id==='spike-growth',
  benefit:(a,b)=>'Overgrown plants cost 4 feet of movement for every foot, so enemies need several turns to leave '+b.name+'.',
  rules:['Plant Growth is Instantaneous and needs no concentration.'],
  limits:()=>['It needs normal plants, and flying creatures ignore it.'],dm:()=>'Whether there are enough plants in the area.'},
]

/** Pairs that no rule above can find. Each line is checked against the library by a test. */
const pairs=[
 ['mage-armor','shield','Defense','one','Mage Armor sets AC to 13 plus Dexterity for 8 hours, and Shield adds 5 when a hit would get through.',['It doesn’t work while wearing armor.','Shield uses your Reaction and a slot each time.'],''],
 ['mirror-image','blur','Defense','one','Blur makes attackers roll with Disadvantage, and Mirror Image can redirect the hits that remain.',['Blindsight and Truesight see through both.','Areas and saves ignore both.'],''],
 ['armor-of-agathys','fire-shield','Defense','one','Each enemy that hits you in melee takes damage from both spells.',['Armor of Agathys ends with its Temporary Hit Points, which don’t add to others.','Ranged attackers take nothing.'],''],
 ['aid','warding-bond','Defense','one','Your ally takes half damage and you take the same amount. Aid gives you both more Hit Points to spend on it.',['You take the damage too, so watch your own Hit Points.','The bond ends if you are more than 60 feet apart.'],''],
 ['beacon-of-hope','cure-wounds','Defense','one','While Beacon of Hope lasts, Cure Wounds heals the highest amount its dice could show.',['It takes a turn to set up.'],''],
 ['beacon-of-hope','mass-healing-word','Defense','one','Mass Healing Word heals up to six allies for its maximum as a Bonus Action.',['It takes a turn to set up.','Both need a level 3 slot.'],''],
 ['gentle-repose','revivify','Defense','either','Gentle Repose stops the clock, so a fallen ally can still be brought back after the first minute.',['Cast Gentle Repose within the minute.','Revivify still consumes its costly diamond.'],''],
 ['leomunds-tiny-hut','alarm','Defense','either','The hut keeps attackers out while you rest, and Alarm wakes you before they gather around it.',['Whoever cast the hut has to stay inside.','Both can be cast as rituals, without a slot.'],''],
 ['silence','web','Control','two','Casters stuck in the webs can’t cast spells with verbal components.',['Spells without a verbal component still work.','Allies inside are silenced too.'],''],
 ['silence','entangle','Control','two','Casters held by the plants can’t cast spells with verbal components.',['Spells without a verbal component still work.','Allies inside are silenced too.'],''],
 ['silence','knock','Exploration','either','Knock can be heard 300 feet away. Inside Silence, nobody hears it.',['Stand outside the silent area to cast Knock, because it needs your voice.','The lock has to be entirely inside.'],'Knock’s sound comes from the lock, so Silence should stop it. Check that your DM agrees.'],
 ['pass-without-trace','invisibility','Exploration','two','The scout is unseen and has +10 to Stealth.',['Invisibility ends when the scout attacks, deals damage or casts a spell.','The scout has to stay within 30 feet of the other caster.'],''],
 ['invisibility','message','Exploration','either','An invisible scout can whisper back through Message without casting anything.',['The caster has to point toward the scout, so agree on where they will be.','Each Message carries one whisper and one reply.'],'Whether you can point at someone you can’t see.'],
 ['arcane-eye','dimension-door','Exploration','one','The eye finds a safe spot behind the door, then you and one ally step there.',['Dimension Door reaches 500 feet.','It takes you and one willing creature.'],''],
 ['scrying','teleport','Exploration','one','Scrying shows the destination first, which makes Teleport less likely to go wrong.',['The target can resist Scrying with a Wisdom save.','A place seen only by magic is still not very familiar.'],'How familiar a place seen through Scrying counts.'],
 ['find-familiar','dragons-breath','Damage','one','The familiar can’t attack, but Dragon’s Breath gives it an action to exhale, so it adds 3d6 to an area each turn.',['A familiar has very few Hit Points.','The breath stops if you lose concentration.'],'Whether a familiar may use its action this way. The rules don’t forbid it.'],
 ['disguise-self','detect-thoughts','Creative','one','You look like someone they trust and read their surface thoughts to answer the right way.',['Touch or close study can reveal the disguise.','Casting in front of people is noticed.'],'How well you play the person you imitate.'],
 ['disguise-self','suggestion','Creative','one','A suggestion sounds more reasonable from a captain or a priest than from a stranger.',['The target still makes its Wisdom save.','Casting in front of people is noticed.'],'Whether the disguise makes the suggestion sound achievable.'],
 ['disguise-self','speak-with-dead','Creative','either','A corpse may refuse its enemies. Looking like a friend can loosen its tongue.',['The corpse knows only what it knew in life.','It answers five questions at most.'],'Whether the corpse is fooled by an illusion.'],
 ['silent-image','minor-illusion','Creative','one','Silent Image shows a moving picture without sound. Minor Illusion adds the growl.',['Things pass through the image, which gives it away.','Studying either one can reveal it.'],''],
]

const at=n=>n?'a level '+n+' slot':'no slot, because it is a cantrip'
const time=s=>/^bonus/i.test(s.castingTime)?'bonus':/^reaction/i.test(s.castingTime)?'reaction':/^action/i.test(s.castingTime)?'action':'long'
/** Does the first spell still work when the same caster acts again? */
const lasts=s=>!instant(s)||/until (?:the )?end of (?:your|its) next turn|for (?:one|1) (?:minute|round)/i.test(s.description)

/**
 * Can these two be cast like this at all? Returns the reason if not, otherwise the order to cast them in.
 * @returns {{ok:false,why:string}|{ok:true,order:string[],notes:string[]}}
 */
export function plan(a,b,two,fight=true,people=['The first character','The second character']){
 const A=a.name,B=b.name,notes=[]
 if(!two&&a.concentration&&b.concentration)return {ok:false,why:'One caster can’t concentrate on both.'}
 if(fight&&!two&&!lasts(a))return {ok:false,why:A+' ends before the same caster acts again.'}
 if(fight&&(time(a)==='long'&&!/8 hours|24 hours|until dispelled|10 days/i.test(a.duration)&&!instant(a)))return {ok:false,why:A+' takes too long to cast in a fight.'}
 if(fight&&time(b)==='long')return {ok:false,why:B+' takes too long to cast in a fight.'}
 const order=[]
 if(two){
  order.push(people[0]+' casts '+A+'.',people[1]+' casts '+B+(fight?' next, ideally in the same round.':' when the moment comes.'))
  if(fight)notes.push(people[1]+' has to act after '+people[0].replace(/^The/,'the')+'. Otherwise they can use Ready, which takes their Reaction and their concentration.')
 }else if(!fight||time(a)==='long'||/^(?:[1-9]\d*) hours?|days/.test(a.duration)&&!a.concentration)order.push('Cast '+A+' beforehand. It lasts '+(instant(a)?'until something ends it':a.duration.toLowerCase())+'.',time(b)==='reaction'?'Cast '+B+' as a Reaction when you need it.':'Then cast '+B+' when the moment comes.')
 else if(time(b)==='reaction')order.push('Cast '+A+' on your turn.','Cast '+B+' as a Reaction before your next turn.')
 else if(time(a)!==time(b)&&(!a.level||!b.level)&&(a.level||time(a)==='action'))order.push('Cast '+A+' and '+B+' in the same turn.')
 else{
  order.push('Cast '+A+' on your first turn.','Cast '+B+' on your next turn.')
  if(time(a)!==time(b)&&a.level&&b.level)notes.push('One is a Bonus Action, but a turn has room for only one spell cast with a slot.')
 }
 return {ok:true,order,notes}
}
const spare=a=>a.filter(Boolean)
/** Who has both spells on their list, such as "Wizard" or "Warlock · Fiend Patron". */
export function together(a,b){
 const lists=[a,b].map(s=>new Set([...list(s.classes),...list(s.settingClasses).map(c=>c+' (Azeroth)')])),special=[a,b].map(s=>new Set(list(s.subclasses)))
 const out=[...lists[0]].filter(c=>lists[1].has(c))
 for(const entry of new Set([...special[0],...special[1]])){
  const main=entry.split(' · ')[0]
  if(!out.includes(main)&&[0,1].every(i=>special[i].has(entry)||lists[i].has(main)))out.push(entry)
 }
 return out
}
function weaknesses(a,b,two){
 const out=[],who=two?'the caster of ':''
 for(const s of [a,b])if(s.concentration)out.push(s.name+' ends if '+(two?who+s.name+' loses':'you lose')+' concentration.')
 if(a.savingThrow?.length&&!a.damage)out.push('It starts only if the target fails its '+list(a.savingThrow).join(' or ')+' save against '+a.name+'.')
 if(a.attack?.length&&!a.savingThrow?.length)out.push(a.name+' has to hit first.')
 for(const s of [a,b])if(/\bhumanoids?\b/i.test((s.description||'').slice(0,160))&&!/beast/i.test((s.description||'').slice(0,160)))out.push(s.name+' works only on Humanoids.')
 if(/end of each of its turns, the target repeats/i.test(a.description||''))out.push('The target repeats its save every turn, so act quickly.')
 return out
}
function limits(a,b){
 const kinds=[...new Set([a,b].flatMap(s=>s.damage&&damageTypesOf(s).length===1?damageTypesOf(s):[]))]
 const conditions=[...new Set([...list(a.conditions),...list(b.conditions)])].filter(c=>!['Invisible'].includes(c))
 return spare([
  kinds.length&&'Resistance or Immunity to '+kinds.join(' or ')+' damage weakens it.',
  conditions.length&&(conditions.length>2?'Creatures immune to its conditions ignore that part.':'Creatures immune to '+conditions.join(' or ')+' ignore that part.'),
 ])
}
function build(a,b,two,parts,fight,people){
 const p=plan(a,b,two,fight,people)
 if(!p.ok)return null
 return {
  id:a.id+'+'+b.id+(two?'+2':''),kind:parts.kind,recipe:parts.id,spells:[a.id,b.id],names:[a.name,b.name],casters:two?2:1,
  order:p.order,slots:[a.name+': '+at(a.level),b.name+': '+at(b.level)],
  benefit:parts.benefit,rules:parts.rules,weaknesses:[...new Set(weaknesses(a,b,two))],
  limits:[...new Set(spare([...parts.limits,...(fight?limits(a,b):[]),...p.notes]))],dm:parts.dm||'',weight:parts.weight,
 }
}

/**
 * @param {import('../types').Spell[]} spells the catalog of the active campaign
 * @param {{spell?:string,kind?:string,casters?:0|1|2,max?:number,mine?:Set<string>,theirs?:Set<string>,people?:string[],limit?:number}} options
 *   `mine` is what the first person can cast and `theirs` what a second one can, with their names in `people`.
 *   Without them, one caster means a class that has both spells.
 */
export function findCombos(spells,{spell,kind,casters=0,max=9,mine,theirs,people,limit=12}={}){
 const usable=spells.filter(s=>s.level<=max),found=new Map()
 const can=(s,who)=>!who||who.has(s.id)
 function offer(a,b,parts,{fight=true,one=true,two=true,fits=()=>true}={}){
  if(a.id===b.id||kind&&parts.kind!==kind||spell&&a.id!==spell&&b.id!==spell)return
  const who=mine?[]:together(a,b)
  const solo=one&&casters!==2&&can(a,mine)&&can(b,mine)&&(mine||who.length)&&fits(false)&&build(a,b,false,{...parts,limits:parts.limits(false)},fight)
  // Two people are suggested when one can't do it alone, or when the player asks for it.
  const straight=can(a,mine)&&can(b,theirs),names=people&&(straight?people:[people[1],people[0]])
  const duo=!solo&&two&&casters!==1&&(straight||can(a,theirs)&&can(b,mine))&&fits(true)&&build(a,b,true,{...parts,limits:parts.limits(true)},fight,names)
  const combo=solo||duo
  if(!combo)return
  if(combo.casters===1&&who.includes('Sorcerer')&&(!a.level||!b.level)&&time(a)==='action'&&time(b)==='action')combo.limits.push('With the Quickened Spell metamagic, a Sorcerer can cast both in one turn.')
  for(const s of [a,b])if(s.edition==='2014')combo.limits.push(s.name+' has no 2024 version, so its 2014 text is used.')
  // Setting-specific lists matter only when no usual class can do it.
  const usual=who.filter(w=>!w.endsWith('(Azeroth)'))
  combo.who=combo.casters===2?names||[]:people?[people[0]]:usual.length?usual:who
  const score=parts.weight+Math.min(rolls(b),45)/15-(combo.casters===2&&!casters?1:0)-Math.abs(a.level-b.level)/4-(isCore(a)&&isCore(b)?0:1.5)
  if(!(found.get(combo.id)?.score>=score))found.set(combo.id,{...combo,score})
 }
 const by=new Map(usable.map(s=>[s.id,s]))
 for(const r of recipes){
  if(kind&&r.kind!==kind)continue
  const firsts=usable.filter(r.first),seconds=usable.filter(r.second)
  for(const a of firsts)for(const b of seconds)if(!spell||a.id===spell||b.id===spell)
   offer(a,b,{id:r.id,kind:r.kind,weight:r.weight,benefit:r.benefit(a,b),rules:r.rules,limits:two=>spare(r.limits?.(a,b,two)||[]),dm:r.dm?.(a,b)},{fits:two=>!r.fits||r.fits(a,b,two)})
 }
 for(const [first,second,type,who,benefit,limit,dm] of pairs){
  const a=by.get(first),b=by.get(second)
  // A pair was written for the library's text, so a changed spell is left out.
  if(a&&b&&library(a)&&library(b))offer(a,b,{id:'pair',kind:type,weight:9,benefit,rules:[],limits:()=>limit,dm},{fight:type==='Damage'||type==='Control',one:who!=='two',two:who!=='one'})
 }
 // The best first, without ten variations of one idea in a row.
 const used={},rows=[...found.values()].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))
 for(const c of rows){
  const other=c.spells.find(id=>id!==spell)
  for(const key of spell?[c.recipe]:[c.recipe,c.spells[0],other])c.score-=c.recipe==='pair'&&key==='pair'?0:(used[key]=(used[key]||0)+1)*0.9
 }
 const total=rows.length
 return {total,combos:rows.sort((a,b)=>b.score-a.score).slice(0,limit)}
}

const pairing=/\b(?:combos?|combin\w*|synerg\w*|pairs?|goes? (?:\w+ )?with|works? (?:\w+ )?with|concentrating|keeps?|uses?|using|casts?|has|have|hold|next turn|follow up)\b|קומבו|לשלב|שילוב|מרוכז/i
// "Can I cast Fireball underwater?" is about Fireball itself.
const itself=/\b(?:can|do|does|should|could|may|to|who|which class(?:es)?)(?: \w+){0,2} (?:use|cast|have|hold|keep)(?: the| a)? $/i
/**
 * The spells a question builds on, such as Web in "What goes well with Web?", and how well each other spell
 * works with them, from 0 to 1. A question that only asks what a spell does has none.
 */
export function partners(spells,question,max=9){
 if(!pairing.test(question))return undefined
 const text=question.replace(/[’‘]/g,"'")
 // One-word names are also everyday words, so they count only when written as a name.
 const named=spells.filter(s=>{
  const name=s.name.replace(/[’‘]/g,"'"),at=text.toLowerCase().indexOf(name.toLowerCase())
  if(at<0||/[a-z]/i.test(text[at-1]||' ')||/[a-z]/i.test(text[at+name.length]||' ')||itself.test(text.slice(0,at)))return false
  return name.includes(' ')||at>0&&text.startsWith(name,at)&&!/[.!?]\s*$/.test(text.slice(0,at))
 }).slice(0,2)
 if(!named.length)return undefined
 const fits=new Map()
 for(const s of named){
  const {combos}=findCombos(spells,{spell:s.id,max:Math.max(max,s.level),limit:60}),best=combos[0]?.score||1
  for(const c of combos)for(const id of c.spells)if(id!==s.id)fits.set(id,Math.max(fits.get(id)||0,c.score/best))
 }
 return {named:named.map(s=>s.id),fits}
}
