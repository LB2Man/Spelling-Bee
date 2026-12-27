// What a conversation is about, worked out by code from the player's own messages. Only this short summary
// travels with the next question, never the earlier messages themselves.
import {namedSpell} from './finder.mjs'
import {limitLabels,readCharacters,readLimits,slotLevel} from './request.mjs'
import {offTopic,thanks} from './topic.mjs'
import {fromHebrew,meaning,tokens} from './search.mjs'

/** @typedef {{characters:any[],level?:number,limits:{type:string,value:any}[],goal:string}} Memory */
/** @returns {Memory} */
export const nothing=()=>({characters:[],level:undefined,limits:[],goal:''})

const continues=/^\s*(?:and|but|or|also|actually|what (?:if|about)|how about|ok(?:ay)?|then|so|no\b|not\b|without|with\b|now|something|anything|make it|same|instead|cheaper|stronger|bigger|weaker|lower|higher|more|less|only|just|maybe|still|except|any other|another|other|others|they|it|he|she|that|this|these|those|i meant|sorry|wait|hmm|which of|from (?:far|a distance|range))\b|^\s*(?:ו|אבל|בעצם|ומה|ומשהו|משהו|מה אם|אז|בלי|גם|במקום|עוד|יותר|פחות|ואם|לא)(?![א-ת]{4})|\b(?:by the way|btw|though|instead|either|as well|too|than that|like that|of those|of them)\b[\s.!?]*$/i
// A complete request for a list stands on its own, even though it names no goal.
const listing=/^\s*(?:list|show me (?:all|the|every)|show (?:all|the|every)|(?:what|which) (?:\w+ ){0,4}spells?)\b/i
const resets=/\b(?:forget|ignore|drop|scrap|never ?mind|leave|stop)\b(?: about)? (?:the |my |that |all )?([^,.;!?]*?)(?=\s*(?:theme|idea|thing|part|stuff|limit|rule|restriction|plan)\b|[,.;!?]|\band\b|$)|(?:תשכחי?|עזבי?|תעזבי?|נשכח) (?:את |מ)?ה?([^,.;!?]*)/i
const everything=/^(?:it|that|this|everything|all(?: of (?:it|that|this))?|זה|הכל)?$/
const allowsConcentration=/\bconcentration (?:is|would be) (?:ok(?:ay)?|fine|allowed)|\b(?:can|may) (?:use |need )?concentrat|\bwith concentration\b|אפשר (?:עם )?ריכוז|ריכוז (?:זה )?בסדר/i
const damageWords={Acid:'acid',Cold:'cold ice frost freeze winter snow',Fire:'fire flame burn lava volcano',Lightning:'lightning electricity storm',Poison:'poison toxic venom',Thunder:'thunder loud',Necrotic:'necrotic death decay',Radiant:'radiant holy light sun',Psychic:'psychic mind',Force:'force'}
// These describe the caster's situation, so they outlive one request. The player sees them and can remove them.
const lasting=new Set(['noVerbal','noSomatic','noCost','noConcentration'])
const single=new Set(['maxSpellLevel','spellLevel','castingTime','school'])
/** Limits the player lifts in words: "a bonus action isn't needed anymore", "I can speak again". */
const lifted=q=>{
 const out=new Set(),off=words=>new RegExp('\\b(?:'+words+')\\b[^.,;!?]{0,20}\\b(?:(?:is|are)(?:n\'t| not) (?:needed|necessary|required|important)|do(?:es)?(?:n\'t| not) matter|(?:is|are) (?:fine|ok(?:ay)?|allowed)(?: now| again| too)?|not needed)|\\b(?:don\'t|do not|no longer) need (?:an? |the |it to be an? )?(?:'+words+')\\b|\\bany (?:'+words+')\\b').test(q)
 if(off('concentration')||allowsConcentration.test(q))out.add('noConcentration')
 if(off('bonus actions?|reactions?|actions?|casting time'))out.add('castingTime').add('avoidTime')
 if(off('(?:spell )?levels?'))out.add('spellLevel').add('maxSpellLevel')
 if(off('schools?'))out.add('school').add('avoidSchool')
 if(off('rituals?'))out.add('ritual')
 if(off('verbal(?: components?)?')||/\bcan (?:speak|talk)(?: again| now)|יכולה? לדבר (?:שוב|עכשיו)/.test(q))out.add('noVerbal')
 if(off('somatic(?: components?)?')||/\bhands are free|\bcan (?:use|move) my hands/.test(q))out.add('noSomatic')
 if(off('cost|money|gold|costly components?')||/\b(?:have|got|found) (?:the |some |enough |plenty of )?(?:diamonds?|gold|money)\b/.test(q))out.add('noCost')
 if(off('damage'))out.add('noDamage').add('avoidDamage').add('dealsDamage')
 return out
}
const restart=/^\W*(?:(?:let'?s )?(?:start (?:over|again|fresh|from scratch)|reset|begin again)|new (?:question|topic|search)|clear (?:everything|all|that))\b|^\W*(?:מההתחלה|נתחיל מחדש|שאלה חדשה)/i
// "Then scare him instead" and "now I need to talk to a corpse" move on from the earlier goal.
const replaces=/\b(?:instead|rather)\b|^\W*(?:ok(?:ay)?,? )?(?:then|now)\b|(?:^|\s)(?:במקום|ועכשיו|עכשיו)(?![א-ת])/i
const negatedWords=/\b(?:not|no|without|isn't|other than|except(?: for)?|besides|nothing with|anything but)\s+(?:(?:an?|the|any)\s+)?([a-z-]+)/g
/** The player wants different spells for the same request. */
export const wantsOthers=question=>/\b(?:what|anything|something|who|any(?:thing)?) else\b|\b(?:other|more|different) (?:options?|ideas?|spells?|suggestions?|choices)\b|\b(?:any|some|show me) (?:others|more)\b|\banother one\b|מה עוד|עוד (?:רעיונות|אפשרויות|לחשים)|משהו אחר/i.test(question)

/** Fold one message into what is known. `followUp` says whether it builds on the earlier request. */
export function listen(/** @type {Memory} */memory,question,spells){
 const read=readCharacters(question,spells),q=question.toLowerCase().replace(/[’‘]/g,"'")
 if(restart.test(q))return {memory:{...nothing(),characters:read.characters.length?read.characters:memory.characters,level:read.level??memory.level},followUp:false}
 const said=readLimits(question),next={...memory,limits:[...memory.limits]}
 const reset=q.match(resets)
 // What the player drops is not part of what they want.
 const own=meaning(reset?question.replace(new RegExp(resets.source,'i'),' '):question)
 const had=memory.goal||memory.limits.length||memory.characters.length
 const lifts=lifted(q)
 const followUp=!!had&&(continues.test(question)||!!reset||lifts.size>0||own.length<2&&!listing.test(question))
 // Who is casting. A level on its own corrects the character already known.
 // "Sorry, I meant sorcerer" corrects the class of the same character, so the level stays.
 const corrected=followUp&&memory.characters.length===1&&read.characters.length===1&&/\b(?:meant|sorry|correction|i mean|not an? \w+)\b|התכוונתי|סליחה/.test(q)?memory.characters[0].level:undefined
 if(read.characters.length){next.characters=read.characters.map(c=>c.level?c:{...c,level:read.level??memory.characters.find(m=>m.class===c.class)?.level??corrected});next.level=read.level??corrected}
 else{
   const level=read.level??Number(q.match(/\b(?:meant|make (?:it|that|me)|now|say) (?:to say )?(?:a )?(?:level|lvl) ?(\d{1,2})\b(?! spells?)/)?.[1]||q.match(/^\s*(?:אני )?(?:עכשיו )?(?:ב?רמה|ב?דרגה) (\d{1,2})(?!\d)/)?.[1]||NaN)
   if(level>=1&&level<=20){
     next.level=level
     if(memory.characters.length===1)next.characters=[{...memory.characters[0],level,upTo:undefined}]
   }
 }
 if(!followUp){next.limits=memory.limits.filter(l=>lasting.has(l.type));next.goal=''}
 if(reset){
   const dropped=(reset[1]??reset[2]??'').trim()
   if(everything.test(dropped)){next.limits=next.limits.filter(l=>lasting.has(l.type));next.goal=''}
   // "Drop the sorcerer" is about who is casting, not about the goal.
   else if(!readCharacters('my '+dropped,spells).characters.length){
     const gone=new Set(tokens(dropped+' '+fromHebrew(dropped)))
     next.goal=''
     next.limits=next.limits.filter(l=>!limitLabels([l]).some(t=>tokens(t+' '+(damageWords[l.value]||'')).some(w=>gone.has(w)))&&!(l.type==='noConcentration'&&/concentrat|ריכוז/.test(dropped)))
   }
 }
 // "Fire is fine again" lifts only the limit on fire.
 const allowed=l=>/^avoid(?:Damage|School|Condition)$/.test(l.type)&&new RegExp('\\b'+String(l.value).toLowerCase()+'\\b(?: damage| spells?)? (?:is|are) (?:fine|ok(?:ay)?|allowed)|\\b(?:can|may) use '+String(l.value).toLowerCase()).test(q)
 next.limits=next.limits.filter(l=>!lifts.has(l.type)&&!allowed(l))
 // While a spell level is set, "what about 5th level?" changes it. "Lower" goes one below the current ceiling.
 const held=next.limits.find(l=>l.type==='spellLevel'),other=Number(q.match(/\b(\d)(?:st|nd|rd|th)(?:[ -]level)?\b/)?.[1]||NaN)
 if(held&&other&&!said.some(l=>/pellLevel/.test(l.type)))said.push({type:'spellLevel',value:other})
 if(followUp&&/\b(?:lower|cheaper|smaller)[ -]?(?:level|slot|spells?)|\ba lower one\b|ברמה (?:יותר )?נמוכה/.test(q)&&!said.some(l=>/pellLevel/.test(l.type)))
   said.push({type:'maxSpellLevel',value:Math.max(0,(held?.value??next.limits.find(l=>l.type==='maxSpellLevel')?.value??topSlot(next))-1)})
 for(const l of said){
   if(lifts.has(l.type))continue
   next.limits=next.limits.filter(k=>!(k.type===l.type&&(single.has(k.type)||k.value===l.value))&&!(/pellLevel/.test(k.type)&&/pellLevel/.test(l.type))&&
     // Asking for fire ends "no fire", and the other way round.
     !(l.type==='dealsDamage'&&(k.type==='noDamage'||k.type==='dealsDamage'||k.type==='avoidDamage'&&k.value===l.value))&&!(l.type==='avoidDamage'&&k.type==='dealsDamage'&&k.value===l.value)&&!(l.type==='noDamage'&&k.type==='dealsDamage')&&
     !(l.type==='castingTime'&&k.type==='avoidTime'&&k.value===l.value)&&!(l.type==='avoidTime'&&k.type==='castingTime'&&k.value===l.value))
   next.limits.push(l)
 }
 // "Immune to cold" ends an ice theme, and "not summoning" ends a summoning one.
 const against=new Set([...next.limits.filter(l=>l.type==='avoidDamage').flatMap(l=>tokens(damageWords[l.value]||'')),...next.limits.filter(l=>l.type==='avoidCondition').flatMap(l=>tokens(conditionGoals[l.value]||'')),
   ...[...q.matchAll(negatedWords)].flatMap(m=>tokens(m[1]))])
 const words=t=>t.split(' ').filter(w=>w&&!tokens(w).some(t=>against.has(t)))
 const mine=words(own.join(' '))
 const before=mine.length&&replaces.test(q)&&!/^\W*now (?:without|with|no)\b/.test(q)?[]:words(next.goal)
 next.goal=[...new Set([...mine,...before])].slice(0,14).join(' ')
 return {memory:next,followUp}
}
const conditionGoals={Charmed:'charm enchant friendly persuade',Frightened:'fear scare frighten terrify',Paralyzed:'paralyze hold',Stunned:'stun',Blinded:'blind',Prone:'prone trip knock',Unconscious:'sleep'}

/**
 * Everything known before the next question. `forgotten` holds labels the player removed by hand. A profile
 * chosen after the first `switched` questions replaces whoever was casting until then.
 */
export function recall(questions,spells,forgotten=/** @type {string[]} */([]),characters=/** @type {any[]} */([]),switched=0){
 let memory={...nothing(),characters:switched?[]:characters}
 for(const [i,q] of questions.entries()){
   if(i===switched&&switched)memory={...memory,characters,level:undefined}
   // Small talk and a look at one spell don't change what the conversation is about.
   if(!offTopic(q,spells)&&!thanks(q)&&!namedSpell(spells,q))memory=listen(memory,q,spells).memory
 }
 if(switched>=questions.length&&switched)memory={...memory,characters,level:undefined}
 return without(memory,forgotten)
}
export const without=(/** @type {Memory} */memory,forgotten)=>!forgotten.length?memory:{
 characters:forgotten.includes(whoLabel(memory))?[]:memory.characters,level:forgotten.includes(whoLabel(memory))?undefined:memory.level,
 limits:memory.limits.filter(l=>!limitLabels([l]).some(t=>forgotten.includes(t))),goal:forgotten.includes('topic')?'':memory.goal
}
export const whoLabel=memory=>memory.characters.map(c=>(c.subclass?.split(' · ')[1]||c.class)+(c.level?' '+c.level:'')).join(' / ')||(memory.level?'Level '+memory.level:'')
/** Short labels for the things the player can see and remove. */
export const remembered=memory=>[whoLabel(memory),...limitLabels(memory.limits)].filter(Boolean)
export const topSlot=memory=>memory.characters.length?Math.max(...memory.characters.map(slotLevel)):9
