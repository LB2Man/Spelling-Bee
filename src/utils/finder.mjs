import {classes,slotLevel} from './intent.mjs'
const hebrew=['ממציא','פייטן','כוהן','דרואיד','פלאדין','סייר','מכשף','וורלוק','אשף']
const effects=[
 [/escape|blink|teleport|לברוח|שיגור/,'teleport'],
 [/shadow|darkness|צללים|חושך/,'darkness invisible shadow'],
 [/freeze|frost|ice\b|קרח|להקפיא/,'cold ice restrained'],
 [/time mage|manipulate time|time magic|controls? time|time wizard|זמן/,'slow haste speed'],
 [/healing|heal\b|ריפוי|לרפא/,'regain heal'],
 [/fire|flame|אש(?!ף)/,'fire flame'],
 [/hide\b|stealth|invisib|להיעלם/,'invisible stealth'],
 [/protect|defen|הגנה/,'shield armor resistance'],
 [/scare|fear|פחד/,'frightened'],
 [/disguise|look like|להתחפש/,'disguise appearance']
]
// Everyday requests, with tie-breakers for common spells. Modified spells
// must qualify on their current mechanics, never their legacy names.
const goals=[
 [/no damage|without (?:doing )?(?:damage|hurt|harm)|just (?:a )?(?:noise|sound)|distract|loud noise|רעש בלבד/,'Sound or distraction',/sound|noise|voice|audible/,'minor-illusion thaumaturgy prestidigitation'],
 [/boom|kaboom|blow .{0,30}up|blow up|explos|explode|detonat|nuke|big blast|פיצוץ|בום|לפוצץ/,'Explosive area damage',/explos|blast|erupt|detonat|thunder damage|fire damage/,'fireball shatter meteor-swarm thunderwave thunderclap'],
 [/aoe|area damage|(?:hit|damage|hurt|wipe out|blast|kill).{0,25}(?:crowd|mob|group|multiple|many|everyone|all |bunch|at once)|נזק אזורי/,'Damage a group',/damage/,'fireball shatter thunderwave spirit-guardians burning-hands'],
 [/push|knock .{0,15}(?:back|away)|get .{0,15}off me|shove|להדוף/,'Push enemies away',/push|knock.{0,20}away/,'thunderwave gust-of-wind thunderous-smite'],
 [/stop .{0,18}mov|root .{0,10}place|lock .{0,10}down|pin .{0,10}down|paraly|immobili|restrain|freeze .{0,15}place|לשתק/,'Stop movement',/restrain|paraly|speed (?:is|becomes) 0/,'hold-person web entangle hold-monster'],
 [/vanish|disappear|unseen|invisib|sneak past|להיעלם/,'Avoid being seen',/invisible|stealth/,'invisibility greater-invisibility pass-without-trace'],
 [/teleport|escape|blink|(?:appear|move|jump) .{0,18}(?:somewhere|elsewhere|balcony|rooftop)|לברוח|שיגור/,'Move instantly',/teleport/,'misty-step dimension-door thunder-step'],
 [/read .{0,15}(?:mind|thought)|what .{0,20}thinking|לקרוא מחשבות/,'Read thoughts',/thoughts|read .{0,15}mind/,'detect-thoughts'],
 [/heal|patch .{0,15}up|back on .{0,10}feet|pick .{0,18}up from 0|לרפא/,'Restore hit points',/regain.{0,25}hit point|heal/,'healing-word cure-wounds mass-healing-word'],
 [/fly|grow wings|soar|take to the sky|לעוף/,'Flight',/flying speed|flight/,'fly'],
 [/talk .{0,12}(?:animals|beasts|pets)|speak with animals/,'Talk to animals',/communicate.{0,25}beast|beasts? .{0,20}communicate/,'speak-with-animals'],
 [/bring .{0,20}back .{0,12}(?:life|dead)|resurrect|revive/,'Return to life',/return.{0,30}life|revive/,'revivify raise-dead resurrection'],
 [/time magic|time wizard|controls? time|manipulate time/,'Change the pace of combat',/speed|slowed/,'haste slow time-stop'],
 [/breathe.{0,12}(underwater|under water)|drown/,'Breathe underwater',/breathe.{0,20}water/,'water-breathing'],
 [/falling|fall off|plummet|parachute/,'Slow a fall',/fall.{0,18}slow|slow.{0,18}fall/,'feather-fall'],
 [/shut .{0,15}up|silence|stop .{0,15}(?:speaking|talking)/,'Prevent speech',/sound|verbal/,'silence'],
 [/unlock|open .{0,14}lock|locked door/,'Open a lock',/unlock|locked/,'knock'],
 [/understand .{0,15}(?:language|writing)|translate/,'Understand languages',/understand.{0,20}language/,'comprehend-languages tongues']
]
import sources from '../data/sources.json' with {type:'json'}

const clean=text=>text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
const titles=Object.entries(sources).flatMap(([code,name])=>
 [name,...(code.length>=3&&code!=='WoW'?[code]:[])].map(t=>[clean(t),code]))
titles.push(['world of warcraft','WoW'],['warcraft','WoW'],['tashas','TCE'],['xanathars','XGE'],['fizbans','FTD'],['strixhaven','SCC'])
export const groupsByBook={Eberron:['ERLW','EFA'],'Forgotten Realms':['FRHoF','SCAG','AitFR-AVT']}
for(const group of Object.keys(groupsByBook))titles.push([clean(group),group])
titles.sort(([a],[b])=>b.length-a.length)

export function sourceQuery(question){
 const text=' '+clean(question)+' '
 const match=titles.find(([name])=>text.includes(' '+name+' '))||
   (/\bWoW\b/.test(question)||/\b(?:from|in|the) wow\b|\bwow (?:book|spells)\b/.test(text)?['wow','WoW']:null)
 if(!match||/\b(?:tashas|fizbans) (?!book\b|spells?\b|cauldron of everything|treasury of dragons)\w/.test(text)&&!text.includes(' from '))return {}
 const [title,code]=match
 const rest=removeFilters(text.replace(' '+title+' ',' ')).replace(/\b(?:what|which|are|is|there|the|all|a|an|list|show|give|me|how|many|can|i|find|get|learn|cast|new|available|spells?|from|in|for|to|of|as|my|book|sourcebook|please|does|have|has|add|added|introduced|released|showing|every|were|did|came|out|expansion|with|by|us|without|no|concentration|level|lvl|\d+)\b/g,' ')
 return {code,listing:!rest.replace(new RegExp('\\b('+classes.join('|')+')s?\\b','gi'),' ').trim()}
}

const schoolPattern=/\b(abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation)\b/i
const spellLevel=/\b(?:spell[- ]level\s*(\d)|(?:level|lvl)[ -]*(\d)(?= spells?\b)|(\d)(?:st|nd|rd|th)[ -]level(?= spells?\b))\b/i
const removeFilters=q=>q.replace(schoolPattern,' ').replace(/\b(?:bonus action|reaction|rituals?|cantrips?|non concentration)\b/g,' ')
function criteria(q){
 const match=q.match(spellLevel)
 const exact=/\bcantrips?\b/.test(q)?0:match?Number(match[1]||match[2]||match[3]):undefined
 const schoolName=q.match(schoolPattern)?.[1]
 const school=/\b(?:school|only)\b/.test(q)||/\b(?:abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation) (?:spells?|cantrips?|rituals?)\b/.test(q)||schoolName===q?schoolName:undefined
 const ritual=/\brituals?\b/.test(q)&&!/(?:no|without|non)[ -]ritual/.test(q)
 const avoidTiming=q.match(/\b(?:no|without|avoid|save my|used my)\s+(?:a |my )?(bonus action|reaction)/)?.[1]
 const timing=avoidTiming?'':/\bbonus action\b/.test(q)?'Bonus Action':/\breaction\b/.test(q)?'Reaction':''
 const silence=/\b(?:no|without|avoid) (?:a |any )?(?:verbal|speaking|talking|words)|\b(?:can't|cannot) speak\b/.test(q)
 const excludeFire=/\b(?:no|without|not|avoid|immune to|resistant to) fire\b/.test(q)
 const damage=q.match(/\b(fire|cold|lightning|thunder|necrotic|radiant|psychic|force|acid|poison|bludgeoning|slashing|piercing) damage\b/)?.[1]
 const requireDamage=damage&&!/\b(?:no|avoid|prevent|resist\w*|reduce|protect\w*|immune|without|absorb\w*|against|not)\b.{0,25}damage/.test(q)
 const harmless=/\b(?:no damage|harmless|without (?:doing |dealing )?(?:any )?damage|without hurting)\b/.test(q)
 // An explosive hit needs area damage. A loud distraction or defense does not.
 const blast=goals[1][0].test(q)&&!/\bboom(?:ing|erang)\b/.test(q)&&!goals[0][0].test(q)&&!harmless&&
   !/\b(protect|survive|stop|avoid|resist|against|sound|noise|illusion|escape|cancel|prevent|counter|fake|silent|booming blade)\b/.test(q)
 const labels=[blast?'Area blast':'',avoidTiming?'No '+avoidTiming:'',requireDamage?damage+' damage':'',harmless?'No damage':'',exact===0?'Cantrips':exact?'Spell level '+exact:'',school,ritual?'Ritual':'',timing,silence?'No verbal component':'',excludeFire?'No fire':''].filter(Boolean)
 return {labels,actor:q.replace(spellLevel,' '),accept:s=>
   (exact===undefined||s.level===exact)&&(!school||s.school.toLowerCase()===school)&&
   (!avoidTiming||s.castingTime.toLowerCase()!==avoidTiming)&&(!ritual||s.ritual)&&(!timing||s.castingTime===timing)&&(!silence||s.components?.verbal===false)&&
   (!requireDamage||String(s.damage?.type).toLowerCase().includes(damage)||new RegExp('(?:deal|take|suffer)s? [^.!?]{0,22}'+damage+' damage','i').test(s.summary||''))&&
   (!blast||isBlast(s))&&(!harmless||!s.damage)&&(!excludeFire||!String(s.damage?.type).toLowerCase().includes('fire'))}
}

/** Restrictions plain wording makes certain. They back up the AI, so they only cover clear refusals. */
export function spokenLimits(question){
 const q=question.toLowerCase().replaceAll('’',"'")
 return {
   noFocus:/(without|no|non|avoid|בלי|ללא)[ -]*(?:requiring )?(concentration|ריכוז)/.test(q),
   noVerbal:/\b(?:can't|cannot|can not) speak\b/.test(q),
   harmless:/\b(?:no damage|harmless|without (?:doing |dealing )?(?:any )?damage)\b/.test(q),
   noFire:/\b(?:without(?: using)?|avoid|immune to) fire\b|בלי אש/.test(q),
   avoidTimes:/\b(?:no|without|avoid|save my|used my)\s+(?:a |my )?bonus action/.test(q)?['Bonus Action']:
     /\b(?:no|without|avoid|save my|used my)\s+(?:a |my )?reaction/.test(q)?['Reaction']:[]
 }
}

function isBlast(s){
 if(!s.damage)return false
 const effect=(s.summary||s.description||'').toLowerCase()
 const area=(s.areaOfEffect||'').toLowerCase()
 if(!/sphere|cube|radius|emanation|cone|cylinder/.test(area+' '+effect))return false
 return /explos|explod|detonat|erupt|blast|burst|shockwave/.test(effect)||
   (/instant/i.test(s.duration)&&/fire|thunder/i.test(String(s.damage.type)))
}

// Keep the whole eligible pool for unusual ideas. Small pools can afford richer rules text.
export function evidence(s,budget){
 const facts=[s.source,...Object.keys(s.alsoIn||{}),s.school,s.castingTime,s.range,s.duration,s.ritual?'ritual':'',
   s.damage?.dice,s.damage?.type,s.areaOfEffect,s.modified?'DM override':''].filter(Boolean).join('|')
 const effect=s.modified?s.description||s.summary:s.summary||s.description
 return (facts+' '+(effect||'')+(effect!==s.description&&s.description?' '+s.description:'')).slice(0,budget)
}

export function shortlist(spells,question,max=9,selected='',exclude=[],focus=false){
 const {code,listing}=sourceQuery(question)
 const q=question.toLowerCase()
 const {labels,actor:raw,accept}=criteria(q)
 const title=code?sources[code]||code:''
 const books=groupsByBook[code]||[code]
 const actor=raw.replace(title.toLowerCase(),'').split(/\b(?:against|enemy|our|my friend|their|the enemy|opposing)\b/)[0]
 const caster=selected||classes.find((c,i)=>new RegExp('\\b'+c+'s?\\b','i').test(actor)||actor.includes(hebrew[i]))
 const level=Number(actor.match(/(?:level|lvl|דרגה|רמה)\s*(\d+)/)?.[1]||actor.match(/(\d+)(?:st|nd|rd|th)[ -]level/)?.[1])
 const cap=Math.min(max,level>=1&&level<=20&&caster?slotLevel({class:caster,level}):9)
 const noFocus=focus||/(without|no|non|avoid|בלי|ללא)[ -]*(?:requiring )?(concentration|ריכוז)/.test(q)
 const eligible=spells.filter(s=>accept(s)&&(!code||books.some(b=>s.source===b||Object.hasOwn(s.alsoIn||{},b)))&&s.level<=cap&&(!caster||s.classes.includes(caster))&&(!noFocus||!s.concentration)&&!exclude.includes(s.id))
 const direct=labels.length&&/^(?:list|which|show|what|how many|all|give me)\b/.test(q)&&
   !removeFilters(clean(q)).replace(new RegExp('\\b('+classes.join('|')+')s?\\b','gi'),' ').replace(/\b(list|which|show|what|how|many|all|give|me|are|the|spells?|level|lvl|without|no|concentration|for|can|i|cast|as|a|an|of|\d+)\b/g,' ').trim()
 const filters=[title,...labels].filter(Boolean).join(' · ')
 if(listing||direct||!eligible.length){
   eligible.sort((a,b)=>a.level-b.level||a.name.localeCompare(b.name))
   return {eligible,options:[],caster,cap,noFocus,filters,listing:title||'the catalog',direct:!!(listing||direct)}
 }
 const budget=eligible.length>450?170:240
 const options=eligible.map(s=>[s.name.slice(0,100),s.level,Number(!!s.concentration),evidence(s,budget)])
 return {eligible,options,caster,cap,noFocus,filters,listing:undefined,direct:false}
}
export function find(spells,question,ai={},max=9,selected='',exclude=[],focus=false){
 const q=question.toLowerCase()
 const caster=selected||classes.find((c,i)=>new RegExp('\\b'+c+'s?\\b','i').test(q)||q.includes(hebrew[i]))||classes.find(c=>c===ai.caster)
 const level=Number(q.replace(spellLevel,' ').match(/(?:level|lvl|דרגה|רמה)\s*(\d+)/)?.[1]||ai.level)
 const cap=level>=1&&level<=20&&caster?slotLevel({class:caster,level}):9
 const noFocus=focus||/(without|no|non|avoid|בלי|ללא)[ -]*(?:requiring )?(concentration|ריכוז)/.test(q)||!!(ai.noFocus&&/focus|concentrat|ריכוז/.test(q))
 const combined=q+' '+(ai.terms||[]).join(' ').toLowerCase()
 const matches=goals.filter(([pattern])=>pattern.test(q))
 const goal=matches.find(g=>g[1]==='Move instantly'&&matches[0]===goals[5])||matches[0]||goals.find(([pattern])=>pattern.test(combined))
 const preferred=goal?.[3].split(' ')||[]
 const avoidFire=/no fire|without fire|not fire|בלי אש/.test(q)
 const requestedType=q.match(/\b(fire|cold|thunder|lightning|acid|radiant|psychic|poison|necrotic|force)\b/)?.[1]
 const groups=effects.filter(([re])=>re.test(q)).map(([,words])=>words.split(' '))
 const words=[...new Set([...(ai.terms||[]).map(t=>t.toLowerCase()),...(q.match(/[a-z]{4,}/g)||[]).filter(x=>!('time controls shadow without escape cast would need looking please want something spell spells wizard character level help with that like have without concentration need make this enemy enemies from what would should find please'.split(' ').includes(x)||classes.some(c=>c.toLowerCase()===x)) )])]
 const hits=[]
 const {accept}=criteria(q)
 for(const s of spells){
   if(!accept(s)||s.level>Math.min(max,cap)||caster&&!s.classes.includes(caster)||noFocus&&s.concentration||exclude.includes(s.id))continue
   const name=s.name.toLowerCase()
   const body=[s.summary,s.description,s.damage?.type,s.conditions].join(' ').toLowerCase()
   const summary=(s.summary||'').toLowerCase()
   const weight=t=>name===t?12:name.includes(t)?8:summary.startsWith(t)?7:summary.includes(t)?4:body.includes(t)?1:0
   const type=String(s.damage?.type||'').toLowerCase()
   if(avoidFire&&type.includes('fire'))continue
   const exact=(' '+q.replace(/[^a-z0-9' -]/g,' ')+' ').includes(' '+name+' ')
   const rank=s.modified?-1:preferred.indexOf(s.id)
   const area=/sphere|cube|cone|radius|cylinder|line\b|emanation/.test((s.areaOfEffect+' '+summary).toLowerCase())
   const evidence=summary||body
   let bonus=0
   if(goal&&!exact){
     if(goal===goals[0]&&s.damage)continue
     if(goal===goals[1]||goal===goals[2]){
       if(!s.damage||(!area&&rank<0)||/weapon attack|melee weapon|melee attack|when hit|if ignited/.test(summary))continue
       if(goal===goals[1]&&rank<0&&!/instant/i.test(s.duration))continue
       if(goal===goals[1]&&rank<0&&!/explos|detonat|erupt|blast/.test(evidence)&&!(/fire|thunder/.test(type)&&/sphere|cube|radius/.test(String(s.areaOfEffect).toLowerCase())))continue
       if(requestedType&&!avoidFire&&!type.includes(requestedType))continue
     }else if(rank<0&&!goal[2].test(evidence))continue
     bonus+=rank>=0?120-15*rank:10
   }
   const suggested=(ai.names||[]).findIndex(n=>n.toLowerCase()===name)
   if(suggested>=0&&!s.modified)bonus+=goal?8-suggested:80-8*suggested
   const score=(exact?500:0)+bonus+groups.reduce((n,g)=>n+Math.max(...g.map(weight))*3,0)+words.reduce((n,t)=>n+weight(t),0)
   if((exact||goal||groups.length||suggested>=0||score>=4)&&score) hits.push({s,score})
 }
 return {intent:goal?.[1],caster,cap:Math.min(max,cap),noFocus,hits:hits.sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.s.id)}
}
