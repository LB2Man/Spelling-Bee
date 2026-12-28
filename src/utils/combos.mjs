// Which spells work together, and why. Combinations come from three places: rules that look for interactions between
// what spells do, a checked list of pairs, and a checked list of three-spell plans. Each one is then tested against
// the spells' own records: who concentrates, what each casting takes, how long the first spell lasts and what the
// second one would undo. No AI is involved, so the same spells always give the same answer.
import {average,damageTypesOf} from './metadata.mjs'
import {isCore} from './search.mjs'
import {classics,myths,pairs,purposes,trios} from './combo-list.mjs'

export {purposes}
const list=v=>Array.isArray(v)?v:v?[v]:[]
export const kinds=[...new Set(Object.values(purposes))]
const set=text=>new Set(text.trim().split(/\s+/))

/* What a spell brings. Library spells are listed by hand after reading their text. A spell that a DM changed or
   wrote counts only while its text still says so. */
const traits={
 // A lasting area that hurts whoever enters it or is moved into it.
 entered:{ids:set('spike-growth cloud-of-daggers moonbeam wall-of-fire spirit-guardians create-bonfire blade-barrier cloudkill incendiary-cloud insect-plague sickening-radiance wall-of-thorns conjure-animals conjure-woodland-beings evards-black-tentacles jallarzis-storm-of-radiance conjure-elemental prismatic-wall'),
  text:/\b(?:enters?|entering|moves? (?:into|within|through))\b/i,also:s=>s.damage&&!/^instant/i.test(s.duration)},
 // A lasting area that hurts whoever starts or ends a turn there.
 stayed:{ids:set('cloud-of-daggers moonbeam wall-of-fire spirit-guardians create-bonfire blade-barrier cloudkill incendiary-cloud insect-plague sickening-radiance wall-of-thorns conjure-animals dawn conjure-woodland-beings jallarzis-storm-of-radiance maelstrom flaming-sphere storm-sphere hunger-of-hadar'),
  text:/\b(?:starts?|ends?|ending|starting) (?:its|their|a) turns?\b/i,also:s=>s.damage&&!/^instant/i.test(s.duration)},
 // Moves a creature against its will, away from the caster.
 pushes:{ids:set('thunderwave gust gust-of-wind pulse-wave telekinesis bigbys-hand'),text:/\bpush/i,also:()=>true},
 // The same, toward the caster or a chosen point.
 pulls:{ids:set('thorn-whip lightning-lure grasping-vine pulse-wave gravity-sinkhole death-grip telekinesis'),text:/\bpull|\bdrag/i,also:()=>true},
 // The target can't leave.
 holds:{ids:set('web entangle ensnaring-strike hold-person hold-monster maximilians-earthen-grasp evards-black-tentacles telekinesis bigbys-hand grasping-vine levitate flesh-to-stone'),
  text:/\b(?:restrained|paralyzed|grappled)\b/i,also:s=>s.savingThrow?.length||s.attack?.length},
 // Every attack against the target has Advantage.
 exposes:{ids:set('faerie-fire guiding-bolt blindness-deafness hold-person hold-monster web entangle ensnaring-strike maximilians-earthen-grasp power-word-stun evards-black-tentacles telekinesis ottos-irresistible-dance color-spray shining-smite blinding-smite flesh-to-stone'),
  text:/\badvantage\b|\b(?:restrained|paralyzed|stunned|blinded)\b/i,also:s=>s.savingThrow?.length||s.attack?.length},
 // The target fails Strength and Dexterity saves.
 helpless:{ids:set('hold-person hold-monster power-word-stun'),text:/\b(?:paralyzed|stunned)\b/i,also:s=>s.savingThrow?.length},
 // The target has Disadvantage on Dexterity saves, or a penalty to them.
 clumsy:{ids:set('web entangle ensnaring-strike maximilians-earthen-grasp evards-black-tentacles telekinesis ottos-irresistible-dance slow'),text:/\brestrained\b|dexterity sav/i,also:s=>s.savingThrow?.length},
 // The target has a penalty to its next save, or to all of them.
 weakens:{ids:set('mind-sliver bane'),text:/subtract/i,also:s=>s.savingThrow?.length},
 // Disadvantage on saves of an ability the caster picks, or on Strength alone.
 cursed:{ids:set('bestow-curse contagion'),text:/disadvantage on (?:ability checks and )?saving throws made with/i,also:()=>true},
 sapped:{ids:set('ray-of-enfeeblement enlarge-reduce'),text:/disadvantage on strength/i,also:()=>true},
 // Getting free takes an ability check.
 stuck:{ids:set('web entangle evards-black-tentacles ensnaring-strike maximilians-earthen-grasp maze phantasmal-force'),text:/\b(?:athletics|acrobatics|investigation)\) check against your spell save DC/i,also:s=>s.savingThrow?.length},
 // Knocks creatures over in an area that stays.
 trips:{ids:set('grease sleet-storm earthquake'),text:/\bprone\b/i,also:s=>!!s.areaOfEffect&&!/^instant/i.test(s.duration)},
 // Creatures that make their own attack rolls for you.
 fighters:{ids:set('animate-dead create-undead animate-objects giant-insect spiritual-weapon mordenkainens-sword summon-aberration summon-beast summon-celestial summon-construct summon-dragon summon-elemental summon-fey summon-fiend summon-undead summon-shadowspawn'),text:/\bspirit\b[^.]*\b(?:attack|allied)/i,also:s=>s.summons},
 // Added to a hit with a weapon that somebody already made.
 smites:{ids:set('divine-smite thunderous-smite blinding-smite staggering-smite banishing-smite searing-smite wrathful-smite'),text:/\bas you hit\b|\btriggering hit\b/i,also:s=>/^bonus/i.test(s.castingTime)},
 // Extra damage or accuracy on every weapon hit.
 sharpens:{ids:set('divine-favor magic-weapon hunters-mark hex crusaders-mantle holy-weapon elemental-weapon enlarge-reduce spirit-shroud'),text:/\b(?:weapon|attack)\b[^.]*\bextra \d+d\d+/i,also:s=>/^bonus|^action/i.test(s.castingTime)&&!/^instant/i.test(s.duration)},
 // Makes attack rolls of the caster or a friend more likely to hit.
 aims:{ids:set('bless greater-invisibility foresight'),text:/\badds? 1d4 to the attack roll/i,also:()=>true},
 // Added to Armor Class, whatever the armor is.
 armors:{ids:set('shield shield-of-faith haste warding-bond'),text:/\+\d bonus to (?:AC|Armor Class)/i,also:()=>true},
 // Attackers miss more often for another reason.
 blurs:{ids:set('blur mirror-image greater-invisibility foresight blade-ward'),text:/disadvantage on attack rolls against/i,also:s=>!s.savingThrow?.length},
 // Ends when the creature takes damage.
 fragile:{ids:set('sleep hypnotic-pattern charm-person charm-monster suggestion mass-suggestion animal-friendship modify-memory friends'),text:/\bif it takes (?:any )?damage\b/i,also:()=>true},
 // Gets a scout to places others can't reach.
 climbs:{ids:set('fly spider-climb longstrider jump gaseous-form water-walk'),text:/\b(?:fly|climb|swim) speed\b/i,also:s=>s.range==='Touch'},
 // Extra damage each time one of the caster's attacks hits.
 perHit:{ids:set('hex hunters-mark spirit-shroud conjure-minor-elementals'),text:/\bextra\b[^.]*\bdamage\b|\bdeal \d+d\d+ extra\b/i,also:s=>s.concentration},
 // Several attack rolls in one casting.
 volley:{ids:set('scorching-ray eldritch-blast'),text:/\b(?:three|two|four|each) (?:fiery )?(?:rays?|beams?|bolts?)\b|\bbeams?\b/i,also:s=>s.attack?.length},
 // Nothing gets in or out.
 seals:{ids:set('wall-of-force forcecage'),text:/\bcan(?:’|')?t (?:leave|pass)|nothing can physically pass/i,also:()=>true},
}
const library=s=>s.source!=='Homebrew'&&!s.modified
export function has(s,name){
 const t=traits[name]
 return library(s)?t.ids.has(s.id):t.text.test(s.description||'')&&!!t.also(s)
}
const id=(...ids)=>s=>library(s)&&ids.includes(s.id)
const windy=s=>/\bstrong wind\b/i.test(s.description)
const burns=s=>damageTypesOf(s).includes('Fire')
const flammable=s=>s.id==='web'&&/flammable/i.test(s.description)
const instant=s=>/^instant/i.test(s.duration)
// Cast once, but what it made is still there next turn.
const remains=id('plant-growth','animate-dead','create-undead','find-familiar','find-steed','gentle-repose','raise-dead','stone-shape','create-or-destroy-water','erupting-earth','transmute-rock','awaken','time-stop')
const rolls=s=>average(String(s.damage?.dice||'').split('/')[0])||0
/** Damage once, on a save against one of the given abilities. */
const saveDamage=(s,abilities)=>!!s.damage&&instant(s)&&list(s.savingThrow).some(a=>abilities.includes(a))&&rolls(s)>0
const attack=s=>!!s.attack?.length&&instant(s)&&rolls(s)>0
const said=s=>s.damage?.dice?s.damage.dice.split('/')[0].trim()+(damageTypesOf(s).length===1?' '+damageTypesOf(s)[0]:''):''
/** Protects or strengthens only the one who casts it. */
const selfish=s=>s.range==='Self'&&!/emanation|allies|aura/i.test((s.areaOfEffect||'')+s.description.slice(0,200))||id('hunters-mark','hex','divine-favor','spirit-shroud','conjure-minor-elementals')(s)
const placed=s=>has(s,'stayed')&&s.range!=='Self'
/** An area on the floor, which flying creatures ignore. */
const floor=id('spike-growth','entangle','grease','evards-black-tentacles','create-bonfire')
const lights=s=>s.level<=2&&s.id!=='darkness'&&/\bshed(?:s|ding)?\b[^.]*\blight\b|\bdim light (?:fills|shines)|\billuminat/i.test(s.description)

/**
 * Do these two get in each other's way, whoever casts them? Returns the reason, or nothing.
 * @returns {{id:string,why:string}|undefined}
 */
export function conflict(a,b){
 for(const [x,y] of [[a,b],[b,a]]){
  if(windy(x)&&/\b(?:wind|gust|tornado)\b/i.test(y.name))return {id:'wind',why:'The wind of '+y.name+' blows '+x.name+' away.'}
  if(flammable(x)&&burns(y))return {id:'burn',why:y.name+' burns the webs away.'}
  if(id('darkness')(x)&&lights(y))return {id:'dark',why:'Darkness ends the light of '+y.name+' where they overlap.'}
  if(id('silence')(x)&&damageTypesOf(y).includes('Thunder')&&damageTypesOf(y).length===1)return {id:'mute',why:'Everything inside Silence is immune to Thunder damage.'}
  if(id('sleet-storm','tidal-wave')(x)&&burns(y)&&!instant(y))return {id:'douse',why:x.name+' puts out the flames of '+y.name+'.'}
  if(id('antimagic-field')(x))return {id:'antimagic',why:'Nothing magical works inside Antimagic Field.'}
  if(id('sanctuary')(x)&&(y.damage||y.savingThrow?.length))return {id:'peace',why:'Sanctuary ends when the protected creature fights or casts.'}
 }
 if(has(a,'fragile')&&(b.damage||has(b,'fighters'))||has(b,'fragile')&&a.damage&&!instant(a))return {id:'wake',why:'Damage ends '+(has(a,'fragile')?a:b).name+'.'}
 if([a,b].every(id('magic-weapon','elemental-weapon')))return {id:'weapon',why:'Each needs a nonmagical weapon.'}
}

/**
 * A rule that finds combinations. `first` and `second` pick the spells, `fits` compares them.
 * `allows` names a conflict that is the very point of the combination. `ask` is a question for the Rules Assistant.
 * @typedef {{id:string,purpose:string,weight:number,first:(s:any)=>boolean,second:(s:any)=>boolean,fits?:(a:any,b:any,two:boolean)=>boolean,benefit:(a:any,b:any)=>string,rules:string[],ask?:string,allows?:string,calm?:boolean,who?:'one'|'two',limits?:(a:any,b:any,two:boolean)=>any[],dm?:(a:any,b:any)=>string}} Recipe
 */
/** @type {Recipe[]} */
export const recipes=[
 {id:'push',purpose:'Forced movement',weight:9,ask:'Does being pushed count as entering an area?',first:s=>has(s,'entered')||placed(s),second:s=>has(s,'pushes')||has(s,'pulls')||id('eldritch-blast')(s),
  // Pushing a creature away from yourself can't put it into an area around you.
  fits:(a,b,two)=>!(a.range==='Self'&&!two&&!has(b,'pulls'))&&!has(b,'entered')&&!has(b,'stayed'),
  benefit:(a,b)=>(b.id==='eldritch-blast'?'With Repelling Blast: ':'')+(a.id==='spike-growth'&&library(a)?(has(b,'pulls')&&!has(b,'pushes')?'Pull':has(b,'pulls')?'Move':'Push')+' enemies over the spikes for '+said(a)+' damage every 5 feet.'
   :has(a,'entered')?b.name+' forces an enemy into '+a.name+', which deals '+(said(a)||'its')+' damage.'
   :'When an enemy gets out of '+a.name+', '+b.name+' puts it back before its next turn.'),
  rules:['Being moved against its will still counts as entering an area.'],
  limits:(a,b)=>[a.id!=='spike-growth'&&has(a,'entered')&&'The area hurts a creature only once per turn, so moving it in and out again adds nothing.',b.id==='gust'&&'Gust moves only a Medium or smaller creature, and only 5 feet.',b.id==='eldritch-blast'&&'It needs the Warlock’s Repelling Blast invocation. Without it, Eldritch Blast doesn’t push.',b.id==='thorn-whip'&&'Thorn Whip pulls only Large or smaller creatures.']},
 {id:'march',purpose:'Forced movement',weight:8.5,ask:'What can Command make a creature do?',first:s=>s.id==='spike-growth'||has(s,'entered'),second:s=>id('command')(s)&&/\bApproach\b/.test(s.description),
  benefit:a=>'Say “Approach”, and the enemy walks straight through '+a.name+(a.id==='spike-growth'?' for '+said(a)+' damage every 5 feet.':' and takes '+(said(a)||'its')+' damage.'),
  rules:['With “Approach”, the target moves toward you by the shortest and most direct route.'],
  limits:a=>[a.range==='Self'?'The target has to start outside the area.':'The shortest route has to lead through the area, so stand on the other side.']},
 {id:'hold',purpose:'Lasting area',weight:8,first:s=>has(s,'holds'),second:s=>has(s,'stayed'),
  fits:(a,b)=>!(a.id==='levitate'&&floor(b)),
  benefit:(a,b)=>'A creature held by '+a.name+' can’t walk out of '+b.name+', so it takes '+(said(b)||'the')+' damage turn after turn.',
  ask:'What does the Restrained condition do?',rules:['Restrained, Grappled and Paralyzed creatures have a Speed of 0.'],
  limits:a=>[a.id==='levitate'&&'It can still pull itself along a wall or a ceiling within reach.']},
 {id:'seal',purpose:'Battlefield control',weight:7,first:s=>has(s,'stayed'),second:s=>has(s,'seals'),
  fits:a=>a.range!=='Self',
  benefit:(a,b)=>b.name+' locks enemies in with '+a.name+', which deals '+(said(a)||'its')+' damage every turn.',
  rules:['An area effect needs a clear path from its point of origin, so the damaging spell has to start inside.'],
  limits:(a,b)=>['Creatures that teleport can still get out'+(b.id==='forcecage'?' if they pass a Charisma save.':'.')],
  dm:()=>'Placing one area exactly inside the other. Agree on it first.'},
 {id:'fire-web',purpose:'Environment',weight:6,allows:'burn',first:flammable,second:s=>burns(s)&&instant(s)&&(!!s.attack?.length||!!s.areaOfEffect),
  benefit:(a,b)=>b.name+' sets the webs on fire. Whoever starts a turn in the burning webs takes 2d4 Fire damage on top.',
  rules:['Each 5-foot cube of webs exposed to fire burns away in 1 round.'],
  limits:()=>['The fire destroys the webs, so nobody stays Restrained for long.']},
 {id:'helpless-save',purpose:'Conditions',weight:9,first:s=>has(s,'helpless'),second:s=>saveDamage(s,['Dexterity','Strength']),
  benefit:(a,b)=>'A creature that failed against '+a.name+' automatically fails the save against '+b.name+' and takes the full '+said(b)+'.',
  ask:'What does the Paralyzed condition do?',rules:['Paralyzed and Stunned creatures automatically fail Strength and Dexterity saves.']},
 {id:'helpless-hit',purpose:'Conditions',weight:8,first:s=>has(s,'helpless'),second:attack,
  benefit:(a,b)=>'Attacks against the target have Advantage, so '+b.name+' ('+said(b)+') is far more likely to hit.'+(a.id.startsWith('hold')?' A hit from within 5 feet is a Critical Hit.':''),
  ask:'What does the Paralyzed condition do?',rules:['A hit from within 5 feet against a Paralyzed creature is always a Critical Hit. A Stunned creature only grants Advantage.'],
  limits:(a,b)=>[list(b.attack).includes('Ranged')&&'A ranged attack from within 5 feet of an enemy that can act has Disadvantage, which cancels the Advantage. An Incapacitated target doesn’t cause that, but its friends do.']},
 {id:'beacon',purpose:'Damage boost',weight:7,first:s=>has(s,'exposes')&&!has(s,'helpless'),second:s=>attack(s),
    benefit:(a,b)=>a.name+' gives '+(a.id==='guiding-bolt'?'the next attack':'attacks')+' against the target Advantage, which '+(has(b,'volley')&&a.id!=='guiding-bolt'?'helps every attack roll of '+b.name:'makes '+b.name+' more likely to hit')+'.',
  ask:'How does Advantage work?',rules:['Advantage means rolling two d20s and using the higher one.'],
  limits:a=>[a.id==='guiding-bolt'&&'Only one attack benefits, and it has to come before the end of the caster’s next turn.']},
 {id:'clumsy',purpose:'Conditions',weight:7,first:s=>has(s,'clumsy'),second:s=>saveDamage(s,['Dexterity']),
  benefit:(a,b)=>(a.id==='slow'?'Slowed targets have −2 on':a.id==='ottos-irresistible-dance'?'Dancing targets have Disadvantage on':'Restrained targets have Disadvantage on')+' the Dexterity save against '+b.name+' ('+said(b)+').',
  ask:'What does the Restrained condition do?',rules:['The Restrained condition gives Disadvantage on Dexterity saves.']},
 {id:'weaken',purpose:'Conditions',weight:6,first:s=>has(s,'weakens')||has(s,'cursed')||has(s,'sapped'),second:s=>!!s.savingThrow?.length&&(s.level>0&&saveDamage(s,list(s.savingThrow))&&rolls(s)>=18||controls(s)),
  fits:(a,b)=>!has(b,'weakens')&&!has(b,'cursed')&&!has(b,'sapped')&&(!has(a,'sapped')||list(b.savingThrow)[0]==='Strength'),
  benefit:(a,b)=>has(a,'weakens')?'The target subtracts 1d4 from its save against '+b.name+', 2.5 on average.':'The target has Disadvantage on the '+list(b.savingThrow)[0]+' save against '+b.name+'.',
  rules:['Penalties from different spells add up. The same spell twice doesn’t.'],
  limits:a=>[a.id==='mind-sliver'&&'Only the next save counts, whatever it is for, and only until the end of the caster’s next turn.',has(a,'cursed')&&'Choose that ability when you cast '+a.name+'.',a.range==='Touch'&&'You have to touch the target.',a.id==='enlarge-reduce'&&'Use the Reduce effect.']},
 {id:'spoil',purpose:'Counter magic',weight:6.5,ask:'How does Counterspell work?',first:s=>has(s,'weakens')||has(s,'cursed'),second:s=>id('counterspell')(s)&&list(s.savingThrow).includes('Constitution'),
  benefit:a=>(has(a,'weakens')?'The enemy caster subtracts 1d4 from':'The enemy caster has Disadvantage on')+' the Constitution save that would beat Counterspell.',
  rules:['Since 2024, the caster you interrupt makes a Constitution save.'],
  limits:a=>[a.id==='mind-sliver'&&'Only the next save counts, and only until the end of the caster’s next turn.',has(a,'cursed')&&'Choose Constitution when you cast '+a.name+'.']},
 {id:'stuck',purpose:'Battlefield control',weight:7,ask:'What does the Restrained condition do?',first:s=>id('hex','bestow-curse')(s)||has(s,'sapped'),second:s=>has(s,'stuck'),
  fits:(a,b)=>!has(a,'sapped')||!id('maze','phantasmal-force')(b),
  benefit:(a,b)=>'Getting free of '+b.name+' takes '+(id('maze','phantasmal-force')(b)?'an Intelligence':'a Strength')+' check. '+a.name+' gives Disadvantage on it.',
  rules:['Disadvantage on ability checks doesn’t affect saving throws.'],
  limits:(a,b)=>[!has(a,'sapped')&&'Choose '+(id('maze','phantasmal-force')(b)?'Intelligence':'Strength')+' when you cast '+a.name+'.',a.id==='enlarge-reduce'&&'Use the Reduce effect.']},
 {id:'per-hit',purpose:'Damage boost',weight:9,first:s=>has(s,'perHit'),second:s=>has(s,'volley'),
  fits:(a,b,two)=>!two,
  benefit:(a,b)=>'Every ray or beam of '+b.name+' that hits adds '+(a.damage?.dice||'the extra damage')+' from '+a.name+'.',
  ask:'Does Eldritch Blast make a separate attack roll for each beam?',rules:['Each ray or beam is its own attack roll.'],
  limits:(a,b)=>[a.id==='spirit-shroud'&&'The target has to be within 10 feet of you.',a.id==='conjure-minor-elementals'&&'The target has to be within 15 feet of you.',b.id==='eldritch-blast'&&'Eldritch Blast has one beam until character level 5.']},
 {id:'mire',purpose:'Battlefield control',weight:7,first:id('plant-growth','transmute-rock'),second:s=>!has(s,'pushes')&&!id('conjure-animals')(s)&&(placed(s)||s.id==='spike-growth'),
  benefit:(a,b)=>(a.id==='plant-growth'?'Overgrown plants cost':'The mud costs')+' 4 feet of movement for every foot, so enemies need several turns to leave '+b.name+'.',
  rules:[],
  limits:a=>[a.id==='plant-growth'?'It needs normal plants, and flying creatures ignore it.':'It needs nonmagical stone, and flying creatures ignore it.'],dm:a=>a.id==='plant-growth'?'Whether there are enough plants in the area.':''},
 {id:'smite',purpose:'Conditions',weight:9,allows:'wake',ask:'What does the Paralyzed condition do?',first:s=>id('hold-person','hold-monster','sleep','eyebite')(s)||has(s,'helpless')&&/paralyzed/i.test(s.description),second:s=>has(s,'smites'),
  benefit:(a,b)=>'A melee hit on '+(id('sleep','eyebite')(a)?'an Unconscious':'a Paralyzed')+' target is a Critical Hit, so the dice of '+b.name+' are doubled.',
  rules:['A Critical Hit doubles all of the attack’s damage dice, including those a spell adds to the hit.'],
  limits:a=>['Attack from within 5 feet.',a.id==='sleep'&&'The target wakes up after the first hit, and it falls asleep only after failing two saves.',a.id==='eyebite'&&'Choose Asleep. The target wakes up after the first hit.']},
 {id:'trip',purpose:'Battlefield control',weight:6.5,ask:'What does the Prone condition do?',first:s=>has(s,'trips'),second:s=>placed(s)&&!has(s,'trips'),
  benefit:(a,b)=>'Enemies fall in '+a.name+'. Standing up takes half their Speed, so few of them get out of '+b.name+' in time.',
  rules:['A Prone creature can only crawl, or spend half its Speed to stand up.'],
  limits:a=>[a.id==='grease'&&'Grease covers only 10 feet by 10 feet, so put it across the way out.',a.id==='sleet-storm'&&'You can’t see into the sleet either.']},
 {id:'drag',purpose:'Lasting area',weight:5.5,first:placed,second:id('ray-of-frost','slow'),
  benefit:(a,b)=>(b.id==='slow'?'Slow halves the target’s Speed':'Ray of Frost takes 10 feet off the target’s Speed')+', so it’s harder to leave '+a.name+' before it does its damage again.',
  rules:[],limits:()=>['Creatures close to the edge can still get out.']},
 {id:'ground',purpose:'Battlefield control',weight:6,first:id('earthbind'),second:s=>floor(s)&&s.id!=='create-bonfire',
  benefit:(a,b)=>'Flying enemies ignore '+b.name+'. Earthbind takes away their wings and brings them down into it.',
  rules:[],limits:()=>['An airborne target sinks 60 feet per round, so it may take a turn to land.']},
 {id:'gather',purpose:'Direct damage',weight:6.5,first:id('gravity-sinkhole'),second:s=>s.level>1&&saveDamage(s,['Dexterity','Constitution','Strength','Intelligence','Wisdom'])&&/sphere|cube|cylinder/i.test(s.areaOfEffect||''),
  benefit:(a,b)=>'The sinkhole pulls enemies together, and then '+b.name+' ('+said(b)+') catches all of them.',
  rules:[],limits:()=>['Act before the enemies’ next turn, or they spread out again.']},
 {id:'welcome',purpose:'Battlefield control',weight:6,who:'two',first:id('banishment','maze'),second:placed,
  benefit:(a,b)=>'The target comes back to the space it left, so '+b.name+' can be waiting for it there.',
  rules:[],
  limits:a=>[a.id==='banishment'&&'Banishment gives you up to a minute to set the trap. End it early for Celestials, Elementals, Fey, Fiends and Aberrations, or they don’t come back.',a.id==='maze'&&'You can’t choose when the target escapes the maze.']},
 {id:'swarm',purpose:'Summoning',weight:6.5,ask:'How does Advantage work?',first:s=>has(s,'fighters'),second:s=>has(s,'exposes')&&!id('guiding-bolt','color-spray')(s)&&!has(s,'smites'),
  benefit:(a,b)=>(id('spiritual-weapon','mordenkainens-sword')(a)?a.name+' attacks':'The creatures from '+a.name+' attack')+' with Advantage against anyone caught by '+b.name+'.',
  rules:['Advantage helps every attack roll, so it’s worth more with more attackers.'],
  limits:(a,b)=>[!!b.areaOfEffect&&b.id!=='faerie-fire'&&!id('spiritual-weapon','mordenkainens-sword')(a)&&'Your creatures can get caught in '+b.name+' too.']},
 {id:'aim',purpose:'Damage boost',weight:6,ask:'How does Advantage work?',first:s=>has(s,'aims'),second:s=>has(s,'volley')||attack(s)&&rolls(s)>=13,
  benefit:(a,b)=>a.id==='bless'?'Bless adds 1d4 to '+(has(b,'volley')?'every attack roll':'the attack roll')+' of '+b.name+'.':a.name+' gives Advantage on '+(has(b,'volley')?'every attack roll':'the attack roll')+' of '+b.name+'.',
  rules:[],limits:a=>[a.id==='greater-invisibility'&&'Blindsight, Truesight and See Invisibility cancel it.']},
 {id:'extra',purpose:'Damage boost',weight:7.5,first:id('haste','swift-quiver'),second:s=>has(s,'sharpens'),
  fits:(a,b,two)=>!(two&&selfish(a)&&selfish(b))&&!(a.id==='swift-quiver'&&b.id==='enlarge-reduce'),
  benefit:(a,b)=>(a.id==='haste'?'Haste gives one more attack every turn':'Swift Quiver gives two more attacks every turn')+', and each hit also carries '+(b.id==='magic-weapon'?'the +1 of Magic Weapon':'the extra '+(/^\d+d\d+/.exec(said(b))?.[0]||'damage')+' of '+b.name)+'.',
  rules:[],limits:(a,b)=>[a.id==='haste'&&'When Haste ends, its target loses a turn.',a.id==='haste'&&selfish(b)&&'Cast Haste on whoever has '+b.name+'.',b.id==='enlarge-reduce'&&'Use the Enlarge effect.']},
 {id:'stack',purpose:'Damage boost',weight:6.5,first:id('divine-favor','magic-weapon'),second:s=>has(s,'sharpens')&&s.id!=='divine-favor'&&s.id!=='magic-weapon',
  fits:(a,b,two)=>!(two&&selfish(a)&&selfish(b)),
  benefit:(a,b)=>a.name+' needs no concentration, so every weapon hit gets '+(a.id==='divine-favor'?'its 1d4 Radiant damage':'its +1')+' and the bonus of '+b.name+'.',
  rules:['Different spells add up. The same spell twice doesn’t.'],limits:(a,b)=>[b.id==='enlarge-reduce'&&'Use the Enlarge effect.']},
 {id:'layers',purpose:'Defense',weight:6.5,first:s=>has(s,'armors')||id('mage-armor')(s),second:s=>has(s,'armors')&&s.id!=='shield'||has(s,'blurs')||s.id==='shield'&&library(s),
  // A bonus from A and one from B is the same pair as the other way around.
  fits:(a,b,two)=>!(two&&selfish(a)&&selfish(b))&&a.id!=='shield'&&!(has(a,'armors')&&has(b,'armors')&&b.id!=='shield'&&a.id>b.id)&&!(b.id==='foresight'&&a.id==='mage-armor'),
  benefit:(a,b)=>(a.id==='mage-armor'?'Mage Armor gives a good AC without armor':a.name+' raises AC'+(({haste:' by 2','shield-of-faith':' by 2','warding-bond':' by 1 and halves all damage'})[a.id]||''))+', and '
   +(b.id==='shield'?'Shield adds 5 more when a hit would get through.':has(b,'armors')?b.name+(({haste:' adds 2 more','warding-bond':' adds 1 more and halves all damage','shield-of-faith':' adds 2 more'})[b.id]||' adds to it')+'.':b.id==='mirror-image'?'Mirror Image can redirect the hits that remain.':b.id==='blade-ward'?'Blade Ward takes 1d4 off every attack roll.':'attackers have Disadvantage because of '+b.name+'.'),
  rules:['Bonuses to AC from different spells add up.'],
  limits:(a,b)=>[a.id==='mage-armor'&&'It doesn’t work while wearing armor.',b.id==='shield'&&'Shield uses your Reaction and a slot each time.','Spells that ask for a save ignore AC.',a.id==='warding-bond'||b.id==='warding-bond'?'Whoever cast the bond takes the same damage as its target.':'']},
 {id:'warm',purpose:'Defense',weight:6,ask:'How does Resistance work?',first:id('fire-shield','protection-from-energy'),second:s=>has(s,'entered')||has(s,'stayed')||id('fireball','lightning-bolt','cone-of-cold','ice-storm')(s),
  fits:(a,b)=>s2(b).some(t=>(a.id==='fire-shield'?['Fire','Cold']:['Acid','Cold','Fire','Lightning','Thunder']).includes(t)),
  benefit:(a,b)=>{const t=s2(b).find(t=>(a.id==='fire-shield'?['Fire','Cold']:['Acid','Cold','Fire','Lightning','Thunder']).includes(t));return (a.id==='fire-shield'?'You have':'Your ally has')+' Resistance to '+t+' damage, so '+b.name+(instant(b)?' can go off right on top of '+(a.id==='fire-shield'?'you':'them')+' for half the damage.':' does only half its damage if '+(a.id==='fire-shield'?'you fight':'they fight')+' inside it.')},
  rules:['Resistance halves the damage. Two sources of Resistance don’t add up.'],
  limits:(a,b)=>[a.id==='fire-shield'?'Choose the '+(s2(b).includes('Fire')?'chill':'warm')+' shield. It protects only you.':'Choose that damage type when you cast it.']},
 {id:'stride',purpose:'Battlefield control',weight:6.5,ask:'What is Difficult Terrain?',first:id('freedom-of-movement'),second:id('web','entangle','evards-black-tentacles','plant-growth','transmute-rock','grasping-vine'),
  benefit:(a,b)=>'Your ally can’t be Restrained or slowed by magic, so they fight freely inside '+b.name+' while enemies are stuck.',
  rules:[],limits:(a,b)=>['It protects one creature.',b.id==='evards-black-tentacles'&&'The tentacles still deal their damage.']},
 {id:'carry',purpose:'Lasting area',weight:7.5,ask:'What is an Emanation?',first:id('spirit-guardians','conjure-woodland-beings'),second:id('haste','misty-step','expeditious-retreat','dimension-door'),
  fits:(a,b,two)=>!(two&&selfish(b)),
  benefit:(a,b)=>(({haste:'Haste doubles your Speed','misty-step':'You teleport 30 feet as a Bonus Action','expeditious-retreat':'You can Dash as a Bonus Action','dimension-door':'You arrive in the middle of them'})[b.id])+', and '+a.name+' hurts everyone it passes over.',
  rules:['The damage also happens when the area moves onto a creature, but only once per turn for each one.'],
  limits:(a,b)=>['You have to come close to the enemies.',b.id==='haste'&&'When Haste ends, its target loses a turn.']},
 {id:'ride',purpose:'Lasting area',weight:7.5,ask:'What is an Emanation?',first:id('longstrider','phantom-steed','find-steed'),second:id('spirit-guardians','conjure-woodland-beings'),
  benefit:(a,b)=>(({longstrider:'You move 10 feet farther','phantom-steed':'You ride at a Speed of 100 feet','find-steed':'Your steed carries you through them'})[a.id])+', and '+b.name+' hurts everyone it passes over.',
  rules:['The damage also happens when the area moves onto a creature, but only once per turn for each one.'],
  limits:a=>['You have to come close to the enemies.',a.id==='phantom-steed'&&'The steed vanishes as soon as it takes damage.']},
 {id:'edge',purpose:'Damage boost',weight:6,who:'one',first:s=>has(s,'sharpens')&&/^bonus/i.test(s.castingTime),second:id('true-strike','booming-blade','green-flame-blade'),
  benefit:(a,b)=>b.name+' is an attack with a weapon, so a hit also gets '+(a.id==='magic-weapon'?'the +1 of Magic Weapon':'the extra '+(/^\d+d\d+/.exec(said(a))?.[0]||'damage')+' of '+a.name)+'.',
  rules:[],limits:()=>['Extra Attack doesn’t work with these cantrips, because they take the Magic action.']},
 {id:'heal',purpose:'Healing',weight:7,first:id('beacon-of-hope'),second:id('aura-of-vitality','healing-word','mass-cure-wounds','healing-spirit','conjure-celestial','regrowth','holy-nova','emerald-blossom'),
  benefit:(a,b)=>'While Beacon of Hope lasts, '+b.name+' heals the highest amount its dice could show.',
  rules:[],limits:()=>['Beacon of Hope lasts 1 minute and takes your first turn.']},
 {id:'scout',purpose:'Stealth',weight:6.5,calm:true,ask:'What does the Invisible condition do?',first:s=>has(s,'climbs'),second:id('invisibility'),
  benefit:a=>'The scout is unseen and '+(({fly:'can fly 60 feet a turn','spider-climb':'walks along walls and ceilings',longstrider:'moves 10 feet farther each turn',jump:'jumps up to 30 feet','gaseous-form':'slips through the smallest gap as mist','water-walk':'crosses water like solid ground'})[a.id]||'gets where others can’t')+'.',
  rules:['An Invisible creature still makes noise and leaves tracks.'],
  limits:()=>['Invisibility ends when the scout attacks, deals damage or casts a spell.']},
 {id:'mask',purpose:'Social',weight:6.5,calm:true,who:'one',ask:'What does the Charmed condition do?',first:id('disguise-self','seeming','alter-self'),second:id('charm-person','friends','charm-monster','modify-memory'),
  benefit:(a,b)=>b.id==='modify-memory'?'Even the memory you change is about the face you wore, not about you.':'They find out later that they were charmed, but they blame the face you wore.',
  rules:['A Charmed creature can’t harm its charmer, who has Advantage on social checks with it.'],
  limits:(a,b)=>[id('charm-person','friends')(b)&&b.name+' works only on Humanoids.','Casting in front of people is noticed.'],dm:()=>'How well you play the person you imitate.'},
 {id:'speak',purpose:'Social',weight:6.5,calm:true,first:id('tongues'),second:id('suggestion','mass-suggestion','geas','zone-of-truth','charm-person','command'),
  benefit:(a,b)=>id('suggestion','mass-suggestion','geas')(b)?b.name+' needs a target that understands you. Tongues makes sure it does.':'Tongues lets you use '+b.name+' on people whose language you don’t know, and understand the answer.',
  rules:[],limits:()=>['The target must know at least one language and be able to hear you.']},
 {id:'beast',purpose:'Exploration',weight:6.5,calm:true,first:id('speak-with-animals'),second:id('dominate-beast','suggestion'),
  benefit:(a,b)=>b.id==='suggestion'?'A Beast can’t follow a suggestion it doesn’t understand. Now it does.':'You control the Beast, and it can also tell you what it noticed during the past day.',
  rules:[],limits:()=>['Animals know little beyond food, danger and places.']},
 {id:'glyph',purpose:'Utility',weight:6.5,calm:true,who:'one',ask:'How does Glyph of Warding store a spell?',first:id('glyph-of-warding'),second:id('haste','fly','hypnotic-pattern','slow','stinking-cloud','hunger-of-hadar','silence','hold-person','invisibility','sleet-storm','dispel-magic','bestow-curse'),
  benefit:(a,b)=>b.name+' waits inside the glyph until someone sets it off'+(b.concentration?', and then lasts its full time without anyone concentrating.':'.'),
  rules:['A spell glyph stores a prepared spell of level 3 or lower that targets one creature or an area.'],
  limits:()=>['The glyph costs 200 GP and an hour, and breaks if it is moved more than 10 feet.','It affects whoever triggers it.']},
 {id:'insurance',purpose:'Utility',weight:6.5,calm:true,who:'one',ask:'How does Contingency work?',first:id('contingency'),second:id('otilukes-resilient-sphere','mirror-image','fire-shield','freedom-of-movement','gaseous-form','greater-invisibility','stoneskin'),
  benefit:(a,b)=>b.name+' goes off by itself when the moment you described comes, without using your turn.',
  rules:['Contingency holds a spell of level 5 or lower with a casting time of an action that can target you.'],
  limits:(a,b)=>['It works only on you, and only once.',b.concentration&&'You still have to concentrate on '+b.name+' when it starts.']},
 {id:'courier',purpose:'Utility',weight:6,who:'one',ask:'How does Find Familiar work?',first:id('find-familiar'),second:s=>s.range==='Touch'&&/^action$/i.test(s.castingTime)&&library(s)&&id('bestow-curse','shocking-grasp','chill-touch','invisibility','fly','greater-invisibility','cure-wounds','inflict-wounds','contagion','protection-from-energy','stoneskin','death-ward','freedom-of-movement','longstrider')(s),
  benefit:(a,b)=>'Your familiar delivers '+b.name+' for you, so you can stay up to 100 feet away.',
  rules:['The familiar uses its Reaction to deliver a spell with a range of Touch.'],
  limits:()=>['A familiar has very few Hit Points.']},
 {id:'floor',purpose:'Conditions',weight:5.5,ask:'What does the Prone condition do?',first:id('command','tashas-hideous-laughter','sleet-storm'),second:s=>!!s.attack?.includes('Melee')&&rolls(s)>=8,
  benefit:(a,b)=>(a.id==='command'?'“Grovel” drops the target Prone':a.name+' drops the target Prone')+', so '+b.name+' has Advantage from within 5 feet.',
  rules:['Attacks from within 5 feet have Advantage against a Prone creature. Attacks from farther away have Disadvantage.'],
  limits:a=>['The target stands up on its turn if it can.',a.id==='tashas-hideous-laughter'&&'Each time the target takes damage, it repeats its save with Advantage.',a.id==='command'&&'The target falls on its own turn, so attack after that.']},
]
const s2=s=>damageTypesOf(s)
const controlled=set('hold-person hold-monster hypnotic-pattern slow blindness-deafness fear banishment polymorph suggestion command tashas-hideous-laughter confusion entangle telekinesis evards-black-tentacles ensnaring-strike maximilians-earthen-grasp watery-sphere mass-suggestion dominate-person dominate-monster otilukes-resilient-sphere')
const controls=s=>library(s)&&controlled.has(s.id)

const at=n=>n?'a level '+n+' slot':'no slot, because it is a cantrip'
const time=s=>/^bonus/i.test(s.castingTime)?'bonus':/^reaction/i.test(s.castingTime)?'reaction':/^action/i.test(s.castingTime)?'action':'long'
/** Does the first spell still work when the same caster acts again? */
const lasts=s=>!instant(s)||remains(s)||/until (?:the )?end of (?:your|its) next turn|for (?:one|1) (?:minute|round)/i.test(s.description)

/**
 * Can these two be cast like this at all? Returns the reason if not, otherwise the order to cast them in.
 * @returns {{ok:false,why:string}|{ok:true,order:string[],notes:string[]}}
 */
export function plan(a,b,two,fight=true,people=['The first caster','The second caster']){
 const A=a.name,B=b.name,notes=[]
 if(!two&&a.concentration&&b.concentration)return {ok:false,why:'One caster can’t concentrate on both.'}
 if(fight&&!two&&!lasts(a))return {ok:false,why:A+' ends before the same caster acts again.'}
 if(fight&&(time(a)==='long'&&!/hour|until dispelled|days/i.test(a.duration)&&!instant(a)))return {ok:false,why:A+' takes too long to cast in a fight.'}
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
/** Who has all of these spells on their list, such as "Wizard" or "Warlock · Fiend Patron". */
export function together(...spells){
 const lists=spells.map(s=>new Set([...list(s.classes),...list(s.settingClasses).map(c=>c+' (Azeroth)')])),special=spells.map(s=>new Set(list(s.subclasses)))
 const out=[...lists[0]].filter(c=>lists.every(l=>l.has(c)))
 for(const entry of new Set(special.flatMap(x=>[...x]))){
  const main=entry.split(' · ')[0]
  if(!out.includes(main)&&spells.every((_,i)=>special[i].has(entry)||lists[i].has(main)))out.push(entry)
 }
 return out
}
/** The usual classes first. Setting-specific lists matter only when no usual class can do it. */
const casterNames=(...spells)=>{const all=together(...spells),usual=all.filter(w=>!w.endsWith('(Azeroth)'));return usual.length?usual:all}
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
/** Which rules a combination uses. Older spells stay usable in 2024 when no newer version replaced them. */
function editionOf(spells){
 const old=spells.filter(s=>s.edition==='2014')
 return !old.length?'2024':old.length===spells.length?'2014':'2024, with '+old.map(s=>s.name).join(' and ')+' from 2014'
}
const describe=(spells,by,parts)=>({
 kind:purposes[parts.purpose],purpose:parts.purpose,recipe:parts.id,spells:spells.map(s=>s.id),names:spells.map(s=>s.name),name:spells.map(s=>s.name).join(' + '),
 by,casters:Math.max(...by)+1,classes:[...new Set(by)].sort().map(n=>casterNames(...spells.filter((_,i)=>by[i]===n))),
 slots:spells.map(s=>s.name+': '+at(s.level)),concentration:spells.filter(s=>s.concentration).map(s=>s.name),
 edition:editionOf(spells),benefit:parts.benefit,rules:parts.rules,ask:parts.ask||'',dm:parts.dm||'',weight:parts.weight,
})
function build(a,b,two,parts,fight,people){
 const p=plan(a,b,two,fight,people)
 if(!p.ok)return null
 return {id:a.id+'+'+b.id+(two?'+2':''),...describe([a,b],[0,two?1:0],parts),order:p.order,weaknesses:[...new Set(weaknesses(a,b,two))],
  limits:[...new Set(spare([...parts.limits,...(fight?limits(a,b):[]),...p.notes]))]}
}
/** Three spells work only if no caster concentrates twice and each caster can have their part. */
export function buildTrio(entry,by,people=['The first caster','The second caster']){
 const spells=entry.ids.map(id=>by.get(id))
 if(spells.some(s=>!s||!library(s)))return null
 for(const n of new Set(entry.by)){
  const own=spells.filter((_,i)=>entry.by[i]===n)
  if(own.filter(s=>s.concentration).length>1||!together(...own).length)return null
 }
 const alone=Math.max(...entry.by)===0,names=alone&&people[0]==='The first caster'?['One caster']:people
 return {id:entry.ids.join('+')+(alone?'':'+2'),...describe(spells,entry.by,{...entry,id:'trio',rules:[],weight:9.5}),
  order:entry.steps.map(t=>t.replace(/\{(\d)\}/g,(_,n)=>names[+n])),
  weaknesses:spells.filter(s=>s.concentration).map(s=>s.name+' ends if '+(alone?'you lose':'its caster loses')+' concentration.'),limits:entry.limits||[]}
}

/**
 * A rule such as "anything that restrains, then any spell with an attack roll" fits dozens of spells, and that is one
 * idea, not dozens. Only its best cards stay, and the first of them carries the others in `also`.
 * @template T @param {T[]} rows @param {number} each @param {string|undefined} spell @returns {(T&{also?:T[]})[]}
 */
function fold(rows,each,spell){
 if(each===Infinity)return rows
 const cards=new Map(),perRule={}
 return rows.filter((/** @type {any} */ c)=>{
  if(c.recipe==='pair'||c.recipe==='trio')return true
  const idea=c.recipe+(spell?c.spells.indexOf(spell):c.spells[0]),first=cards.get(idea)
  // The best known combinations always keep their own card.
  if(first&&!(spell&&(perRule[idea]<each||classics.has(c.spells.join('+'))))){first.also.push(c);return false}
  if(!spell&&perRule[c.recipe]>=each)return false
  const key=spell?idea:c.recipe
  perRule[key]=(perRule[key]||0)+1
  if(!first)cards.set(idea,c)
  c.also=[]
  return true
 })
}
/**
 * @param {import('../types').Spell[]} spells the catalog of the active campaign
 * @param {{spell?:string,kind?:string,purpose?:string,casters?:0|1|2,max?:number,count?:0|2|3,each?:number,mine?:Set<string>,theirs?:Set<string>,people?:string[],limit?:number}} options
 *   `mine` is what the first person can cast and `theirs` what a second one can, with their names in `people`.
 *   Without them, one caster means a class that has all the spells. `count` asks for two or three spells, and `each` is the most
 *   cards one rule may add. The rest of its spells are then in `also` of its best card.
 */
export function findCombos(spells,{spell,kind,purpose,casters=0,max=9,count=0,each=Infinity,mine,theirs,people,limit=12}={}){
 const usable=spells.filter(s=>s.level<=max),found=new Map(),by=new Map(usable.map(s=>[s.id,s]))
 const can=(s,who)=>!who||who.has(s.id)
 const wanted=p=>!(kind&&purposes[p]!==kind||purpose&&p!==purpose)
 function keep(combo,score){
  // The same spells in the other order, or found by another rule: only the better explanation stays.
  const key=[...combo.spells].sort().join('+')
  if(!(found.get(key)?.score>=score))found.set(key,{...combo,score})
 }
 const settings=group=>group.every(isCore)?0:1.5
 function offer(a,b,parts,{fight=true,one=true,two=true,fits=()=>true,allows=''}={}){
  if(a.id===b.id||spell&&a.id!==spell&&b.id!==spell)return
  const clash=conflict(a,b)
  if(clash&&clash.id!==allows)return
  const both=mine?[]:together(a,b)
  let solo=one&&casters!==2&&can(a,mine)&&can(b,mine)&&(mine||both.length)&&fits(false)&&build(a,b,false,{...parts,limits:parts.limits(false)},fight)
  // Two people are suggested when one can't do it alone, or when the player asks for it.
  const straight=can(a,mine)&&can(b,theirs),names=people&&(straight?people:[people[1],people[0]])
  const duo=!solo&&two&&casters!==1&&(straight||can(a,theirs)&&can(b,mine))&&fits(true)&&build(a,b,true,{...parts,limits:parts.limits(true)},fight,names)
  if(solo&&!mine&&!casters&&two&&both.every(c=>c.includes(' · '))&&fits(true)){
   // Only a rare subclass has both, so two ordinary casters are the better example.
   const pair=build(a,b,true,{...parts,limits:parts.limits(true)},fight)
   if(pair)solo={...pair,alone:both}
  }
  const combo=solo||duo
  if(!combo)return
  if(combo.casters===1&&combo.classes[0].includes('Sorcerer')&&(!a.level||!b.level)&&time(a)==='action'&&time(b)==='action')combo.limits.push('With the Quickened Spell metamagic, a Sorcerer can cast both in one turn.')
  combo.who=!people?[]:combo.casters===2?names:[people[0]]
  // Useful and dependable first: strong follow-ups count for it. Failed saves, a second caster, spells of very
  // different levels, setting books and open questions for the DM count against it.
  const gates=(a.savingThrow?.length&&!a.damage?1:0)+(list(b.savingThrow).length&&!b.damage?0.5:0)
  keep(combo,parts.weight+Math.min(rolls(b),36)/18+(classics.has(a.id+'+'+b.id)?2.5:0)-(combo.casters===2&&!casters?1:0)-(a.level&&b.level?Math.abs(a.level-b.level)/3:-0.3)-Math.max(0,a.level-5,b.level-5)/2-gates/2-(combo.dm?1:0)-settings([a,b]))
 }
 if(count!==3){
  for(const r of recipes){
   if(!wanted(r.purpose))continue
   const firsts=usable.filter(r.first),seconds=usable.filter(r.second)
   for(const a of firsts)for(const b of seconds)if(!spell||a.id===spell||b.id===spell)
    offer(a,b,{id:r.id,purpose:r.purpose,weight:r.weight,ask:r.ask,benefit:r.benefit(a,b),rules:r.rules,limits:two=>spare(r.limits?.(a,b,two)||[]),dm:r.dm?.(a,b)},{fight:!r.calm,one:r.who!=='two',two:r.who!=='one',allows:r.allows,fits:two=>!r.fits||r.fits(a,b,two)})
  }
  for(const [first,second,type,who,benefit,limit,dm] of pairs){
   const a=by.get(first),b=by.get(second)
   // A pair was written for the library's text, so a changed spell is left out.
   if(a&&b&&wanted(type)&&library(a)&&library(b))offer(a,b,{id:'pair',purpose:type,weight:9.5,benefit,rules:[],limits:()=>limit,dm},{fight:['Direct damage','Conditions','Battlefield control'].includes(type),one:who!=='two',two:who!=='one'})
  }
 }
 if(count!==2)for(const entry of trios){
  if(!wanted(entry.purpose)||spell&&!entry.ids.includes(spell))continue
  const alone=Math.max(...entry.by)===0
  if(casters===1&&!alone||casters===2&&alone)continue
  const has=(who,n)=>entry.ids.every((id,i)=>entry.by[i]!==n||!who||who.has(id))
  // Two people can share the parts either way around.
  const straight=has(mine,0)&&(alone||has(theirs,1)),swapped=!alone&&has(theirs,0)&&has(mine,1)
  if(!straight&&!swapped)continue
  const names=people&&(straight?people:[people[1],people[0]]),combo=buildTrio(entry,by,names)
  if(combo)keep({...combo,who:!people?[]:alone?[people[0]]:names},9.5-(alone||casters?0:1)-(combo.dm?1:0)-(spell?1.2:0))
 }
 // The best first. What barely helps is left out.
 const rows=fold([...found.values()].filter(c=>c.score>=3.5).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)),each,spell)
 const used={},wide=purpose?.length||kind?.length
 for(const c of rows)for(const [key,cost] of [[c.recipe==='pair'||c.recipe==='trio'?'':c.recipe,0.9],[c.purpose,wide?0:0.35],...c.spells.filter(id=>id!==spell).map(id=>[id,spell?0.4:0.9])])
  if(key)c.score-=(used[key]=(used[key]||0)+1)*Number(cost)
 return {total:rows.length,combos:rows.sort((a,b)=>b.score-a.score).slice(0,limit)}
}
/** Popular advice about a spell that its text doesn't support. */
export const misleading=(spells,spell)=>{
 const by=new Map(spells.map(s=>[s.id,s]))
 return myths.filter(([a,b])=>(a===spell||b===spell)&&[a,b].every(id=>by.get(id)&&library(by.get(id)))).map(([a,b,why])=>({names:[by.get(a).name,by.get(b).name],why}))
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
