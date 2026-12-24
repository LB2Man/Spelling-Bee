import {classes,clean,limitLabels,readRequest,sourceQuery} from './request.mjs'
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
 [/disguise|look like|להתחפש/,'disguise appearance'],
 // Themes and backgrounds
 [/lightning|storm|tempest|ברק|סערה/,'lightning storm thunder'],
 [/volcan|lava|magma|הר געש/,'fire erupt molten'],
 [/wol(?:f|ves)|beasts?\b|animals?\b|poach|hunter|זאב|חיות/,'beast animal'],
 [/\bsea\b|ocean|ship|sailor|underwater|drown|\bים\b|ספינה|מתחת למים/,'water wave breathe'],
 [/grave|corpse|undead|necromanc|\bdead\b|קבר|מתים/,'undead dead corpse necrotic'],
 [/plants?\b|garden|forest|vines?|צמחים|יער/,'plant vine thorn'],
 [/circus|perform|party|show|magician|מופע|מסיבה/,'illusion lights harmless laughter'],
 [/winter|snow|blizzard|חורף|שלג/,'cold ice snow frost'],
 [/library|librarian|scholar|quiet|ספרן/,'silence language read'],
 [/alone|lonely|companion|pet\b|helpers?\b|חבר דמיוני/,'summon spirit companion servant'],
 [/thief|steal|sneak|burglar|גנב|להתגנב/,'invisible unlock silent disguise']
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

const classWords=new RegExp('\\b('+classes.join('|')+')s?\\b','gi')
const removeFilters=q=>q.replace(/\b(abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation)\b/i,' ').replace(/\b(?:bonus action|reaction|rituals?|cantrips?|non concentration)\b/g,' ')
/** A plain "list the spells in this book" question. */
function wantsBook(rest){
 return rest!==undefined&&!removeFilters(rest).replace(/\b(?:what|which|are|is|there|the|all|a|an|list|show|give|me|how|many|can|i|find|get|learn|cast|new|available|spells?|from|in|for|to|of|as|my|book|sourcebook|please|does|have|has|add|added|introduced|released|showing|every|were|did|came|out|expansion|with|by|us|without|no|concentration|level|lvl|\d+)\b/g,' ')
   .replace(classWords,' ').trim()
}

/** The spell a question simply names, as in "What does Counterspell do?". */
export function namedSpell(spells,question){
 if(/[א-ת]/.test(question.replace(/מה|עושה|זה|הלחש|לחש|הקסם|תסבירי?|לי|על|איך|עובד/g,'')))return undefined
 const name=clean(question).replace(/^(?:(?:what|whats|how|tell me|show me|show|explain|describe|find|open|look up)\b ?)?(?:(?:does|is|about|do)\b ?)?(?:the (?:spell )?)?/,'').replace(/ (?:do|does|work|spell|mean)$/,'').replace(/^spell /,'')
 return name?spells.find(s=>[s.name,...(s.aliases||[])].some(n=>clean(n)===name)):undefined
}

/** Best on-device matches first. Every spell passed in is already allowed; this only orders them. */
function rank(eligible,question,ai={}){
 const q=question.toLowerCase()
 const combined=q+' '+(ai.terms||[]).join(' ').toLowerCase()
 const matches=goals.filter(([pattern])=>pattern.test(q))
 const goal=matches.find(g=>g[1]==='Move instantly'&&matches[0]===goals[5])||matches[0]||goals.find(([pattern])=>pattern.test(combined))
 const preferred=goal?.[3].split(' ')||[]
 const avoidFire=/no fire|without fire|not fire|בלי אש/.test(q)
 const requestedType=q.match(/\b(fire|cold|thunder|lightning|acid|radiant|psychic|poison|necrotic|force)\b/)?.[1]
 const groups=effects.filter(([re])=>re.test(q)).map(([,words])=>words.split(' '))
 const words=[...new Set([...(ai.terms||[]).map(t=>t.toLowerCase()),...(q.match(/[a-z]{4,}/g)||[]).filter(x=>!('time controls shadow without escape cast would need looking please want something spell spells wizard character level help with that like have without concentration need make this enemy enemies from what would should find please'.split(' ').includes(x)||classes.some(c=>c.toLowerCase()===x)) )])]
 const hits=[]
 for(const s of eligible){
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
 return {intent:goal?.[1],hits:hits.sort((a,b)=>b.score-a.score).map(x=>x.s)}
}

export function find(spells,question,ai={},max=9,selected='',exclude=/** @type {string[]} */([]),focus=false,count=3){
 const {eligible,caster,cap,limits}=readRequest(spells,question,{caster:selected,max,exclude,focus})
 const {intent,hits}=rank(eligible,question,ai)
 return {intent,caster,cap,noFocus:limits.some(l=>l.type==='noConcentration'),hits:hits.slice(0,count).map(s=>s.id)}
}

// Likely matches get their rules text. The rest keep a one-line effect, so unusual ideas stay possible.
const DETAILED=40
function evidence(s,detailed,brief){
 const effect=s.modified?s.description||s.summary:s.summary||s.description||''
 if(!detailed)return (effect+(brief>90&&s.description&&s.description!==effect?' '+s.description:'')).replace(/\s+/g,' ').slice(0,brief)
 const facts=[s.source,...Object.keys(s.alsoIn||{}),s.school,s.castingTime,s.range,s.duration,s.ritual?'ritual':'',
   s.damage?.dice,s.damage?.type,s.areaOfEffect,s.modified?'DM override':''].filter(Boolean).join('|')
 return (facts+' '+effect+(effect!==s.description&&s.description?' '+s.description:'')).replace(/\s+/g,' ').slice(0,460)
}

/** Everything code knows about a question: allowed spells, applied limits and the table for the AI. */
export function shortlist(spells,question,max=9,selected='',exclude=/** @type {string[]} */([]),focus=false){
 const request=readRequest(spells,question,{caster:selected,max,exclude,focus})
 const {limits,labels}=request
 let {eligible}=request
 const {code,rest}=sourceQuery(question)
 const stated=limits.filter(l=>l.type!=='book')
 const q=question.toLowerCase()
 const direct=wantsBook(rest)||stated.length>0&&/^(?:list|which|show|what|how many|all|give me)\b/.test(q)&&
   !removeFilters(clean(q)).replace(classWords,' ').replace(/\b(list|which|show|what|how|many|all|give|me|are|the|spells?|level|lvl|without|no|concentration|for|can|i|cast|as|a|an|of|\d+)\b/g,' ').trim()||
   stated.length>0&&!removeFilters(clean(q)).replace(classWords,' ').replace(/\b(spells?|level|lvl|the|\d+)\b/g,' ').trim()&&!/[א-ת]/.test(q)
 const base={...request,noFocus:limits.some(l=>l.type==='noConcentration'),filters:labels}
 if(direct||!eligible.length){
   eligible=[...eligible].sort((a,b)=>a.level-b.level||a.name.localeCompare(b.name))
   return {...base,eligible,options:[],listing:code?labels.find(l=>l===sourceTitle(limits))||'the catalog':'the catalog',direct}
 }
 const top=rank(eligible,question).hits.slice(0,DETAILED),chosen=new Set(top)
 eligible=[...top,...eligible.filter(s=>!chosen.has(s))]
 const brief=eligible.length>250?90:170
 const options=eligible.map((s,i)=>[s.name.slice(0,100),s.level,Number(!!s.concentration),evidence(s,i<DETAILED,brief)])
 return {...base,eligible,options,listing:undefined,direct:false}
}
const sourceTitle=limits=>limitLabels(limits.filter(l=>l.type==='book'))[0]
