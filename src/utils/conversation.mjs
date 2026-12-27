// What a conversation is about, worked out by code from the player's own messages. Only this short summary
// travels with the next question, never the earlier messages themselves.
import {limitLabels,readCharacters,readLimits,slotLevel} from './request.mjs'
import {offTopic} from './topic.mjs'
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
// These describe the caster's situation. The rest belong to one request and end with it.
const lasting=new Set(['noVerbal','noSomatic','noCost'])
const single=new Set(['maxSpellLevel','spellLevel','castingTime','school'])

/** Fold one message into what is known. `followUp` says whether it builds on the earlier request. */
export function listen(/** @type {Memory} */memory,question,spells){
 const read=readCharacters(question,spells),said=readLimits(question),q=question.toLowerCase()
 const next={...memory,limits:[...memory.limits]}
 const reset=q.match(resets),own=meaning(question)
 const had=memory.goal||memory.limits.length||memory.characters.length
 const followUp=!!had&&(continues.test(question)||!!reset||own.length<2&&!listing.test(question))
 // Who is casting. A level on its own corrects the character already known.
 if(read.characters.length){next.characters=read.characters.map(c=>c.level?c:{...c,level:read.level??memory.characters.find(m=>m.class===c.class)?.level});next.level=read.level}
 else{
   const level=read.level??Number(q.match(/\b(?:meant|make (?:it|that|me)|now|say) (?:to say )?(?:a )?(?:level|lvl) ?(\d{1,2})\b/)?.[1]||NaN)
   if(level>=1&&level<=20){
     next.level=level
     if(memory.characters.length===1)next.characters=[{...memory.characters[0],level,upTo:undefined}]
   }
 }
 if(!followUp){next.limits=memory.limits.filter(l=>lasting.has(l.type));next.goal=''}
 if(reset){
   const dropped=(reset[1]??reset[2]??'').trim()
   if(everything.test(dropped)){next.limits=next.limits.filter(l=>lasting.has(l.type));next.goal=''}
   else{
     const gone=new Set(tokens(dropped+' '+fromHebrew(dropped)))
     next.goal=''
     next.limits=next.limits.filter(l=>!limitLabels([l]).some(t=>tokens(t+' '+(damageWords[l.value]||'')).some(w=>gone.has(w)))&&!(l.type==='noConcentration'&&/concentrat|ריכוז/.test(dropped)))
   }
 }
 if(allowsConcentration.test(question))next.limits=next.limits.filter(l=>l.type!=='noConcentration')
 for(const l of said){
   next.limits=next.limits.filter(k=>!(k.type===l.type&&(single.has(k.type)||k.value===l.value))&&!(l.type==='spellLevel'&&k.type==='maxSpellLevel')&&!(l.type==='maxSpellLevel'&&k.type==='spellLevel')&&!(l.type==='dealsDamage'&&k.type==='avoidDamage'&&k.value===l.value))
   next.limits.push(l)
 }
 // "Immune to cold" ends an ice theme.
 const against=new Set(next.limits.filter(l=>l.type==='avoidDamage').flatMap(l=>tokens(damageWords[l.value]||'')))
 const words=t=>t.split(' ').filter(w=>w&&!against.has(w))
 next.goal=[...new Set([...words(own.join(' ')),...words(next.goal)])].slice(0,14).join(' ')
 return {memory:next,followUp}
}

/** Everything known before the next question. `forgotten` holds labels the player removed by hand. */
export function recall(questions,spells,forgotten=/** @type {string[]} */([]),characters=/** @type {any[]} */([])){
 let memory={...nothing(),characters}
 // Small talk in between doesn't change what the conversation is about.
 for(const q of questions.filter(q=>!offTopic(q,spells)).slice(-12))memory=listen(memory,q,spells).memory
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
