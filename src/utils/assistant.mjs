import {closest,namedSpell,shortlist} from './finder.mjs'
import {acceptLimits,limitLabels,replyLanguage,satisfies,tableFilters} from './request.mjs'
import {listen,recall,remembered,wantsOthers} from './conversation.mjs'
import {offTopic,thanks} from './topic.mjs'
import {meaning,storyScores} from './search.mjs'
import {catalogReason,excused,groundedReason} from './claims.mjs'
import {answerRules,isRules} from './rules.mjs'

/** Turn a failed response into one reason code. The function sends its own; Netlify's rate limiter sends no JSON. */
export function failureCode(status,code){
 return code||(status===429?'busy':status===504?'timeout':status===502?'invalid_reply':'outage')
}

const reasons={
 busy:['You asked several questions quickly. Wait a minute, then try again.','שאלת כמה שאלות ברצף. כדאי לחכות דקה ולנסות שוב.'],
 rate_limit:['The free AI service is busy. Try again in a minute.','שירות ה-AI החינמי עמוס. אפשר לנסות שוב בעוד דקה.'],
 daily_quota:['Today’s free AI allowance is used up. It resets once a day.','מכסת ה-AI החינמית להיום נגמרה. היא מתאפסת פעם ביום.'],
 outage:['Google’s AI is temporarily unavailable. Try again shortly.','ה-AI של גוגל אינו זמין כרגע. אפשר לנסות שוב עוד מעט.'],
 timeout:['The AI took too long to answer. Try again shortly.','ה-AI לא ענה בזמן. אפשר לנסות שוב עוד מעט.'],
 network:['I couldn’t reach the AI. Check your connection.','לא הצלחתי להגיע ל-AI. כדאי לבדוק את החיבור לאינטרנט.'],
 invalid_reply:['The AI’s answer didn’t pass my checks, so I left it out.','התשובה של ה-AI לא עברה את הבדיקות שלי, אז לא הצגתי אותה.'],
 setup:['The site’s AI connection needs the site owner’s attention.','חיבור ה-AI של האתר דורש טיפול של בעל האתר.']
}
/** Explain a failure to a player. Setup problems keep their code so the site owner can act on a screenshot. */
export function explain(code,he=false){
 const known=reasons[code]
 return known?known[he?1:0]:reasons.setup[he?1:0].replace(/\.$/,' ('+code+').')
}

/** Ask the Netlify function. Resolves to its reply or {failure}; it never throws. */
export async function askServer(body,send=fetch,signal=/** @type {AbortSignal|undefined} */(undefined)){
 try{
   const response=await send('/api/beeatrice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000)})
   const data=await response.json().catch(()=>null)
   if(!response.ok)return {failure:failureCode(response.status,data?.code)}
   return data||{failure:'invalid_reply'}
 }catch(error){return {failure:signal?.aborted?'stopped':error?.name==='TimeoutError'?'timeout':'network'}}
}

export const STORY=1800
const aboutCharacter=/\b(?:my|this|the|our) (?:\w+ )?(?:character|backstory|story|build|hero|personality|background|theme|concept|document|sheet|journal|lore)\b|\b(?:fits?|suits?|match(?:es)?|for|like|about) (?:me|him|her|them|my \w+)\b|הדמות|סיפור (?:ה)?רקע|מתאים (?:לי|לו|לה)/i
/** Whether a question is about the character rather than spells in general. */
export const isPersonal=question=>aboutCharacter.test(question)||!meaning(question).length
// On-device answers are ranked by shared words, so a long list would mostly add noise.
const LOCAL=10
const count=n=>n+' matching spell'+(n===1?'':'s')
const vocabulary=spells=>spells.map(s=>s.name+' '+(s.summary||'')).join(' ').toLowerCase()

/**
 * Answer one question with at most one AI request. Code reads the character and the stated limits, and only
 * spells that pass them are offered. The AI chooses and explains. Code then checks every explanation against
 * the spell's own record. `table` holds the library filters for the request, so results can open in the big table. On-device answers use the same allowed spells. The site and the benchmark share this path.
 * @param {{spells:any[],question:string,max?:number,caster?:string,exclude?:string[],focus?:boolean,history?:string[],forgotten?:string[],character?:any[],switched?:number,shown?:string[],again?:boolean,story?:string,share?:string,ask?:(body:any)=>Promise<any>,rulebook?:()=>Promise<any[]>,rules?:boolean,ruling?:string,about?:string,house?:string}} request
 * `rulebook` loads the rules when a question needs them, `rules` says that the player asked for a ruling, `ruling` is the last question if that was one, `about` the spell that "this spell" means, and `house` holds the campaign's own rules.
 * @returns {Promise<{via:'ai'|'catalog'|'local'|'rules',ids:string[],filters:string[],table:Record<string,string[]>,eligible:any[],language:string,memory:string[],reasons?:string[],problems?:string[],links?:(string|undefined)[],message?:string,failure?:string,kept?:boolean,answer?:import('./rules.mjs').RulesAnswer}>}
 */
export async function recommend({spells,question,max=9,caster='',exclude=[],focus=false,history=[],forgotten=[],character=[],switched=0,shown=[],again=false,story='',share='',ask,rulebook,rules=false,ruling='',about='',house=''}){
 // How the rules work is a different job from choosing a spell. Those answers quote the rulebook.
 if(rulebook&&!thanks(question)&&(rules||isRules(question,ruling,spells))){
   const book=await rulebook().catch(()=>undefined),language=replyLanguage(question,vocabulary(spells)),known=recall(history,spells,forgotten,character,switched)
   const base={filters:[],table:{},eligible:[],language,memory:remembered(known),ids:[],via:/** @type {const} */('rules')}
   if(!book)return {...base,message:'The rulebook isn’t on this device yet. Connect to the internet once and ask again.'}
   const answer=await answerRules({rules:book,spells,question,before:ruling,shown:spells.find(s=>s.id===about),house,language,ask})
   return {...base,ids:answer.spells,answer,failure:answer.failure}
 }
 // Earlier messages become a short summary. A question that starts a new topic keeps only the character.
 // Asking about a spell by name is answered whoever the character is.
 const before=(history.length||character.length)&&!namedSpell(spells,question)?recall(history,spells,forgotten,character,switched):undefined
 const heard=before&&listen(before,question,spells)
 // A question about the character, or one without a goal of its own, is answered from their story.
 const asked=question.replace(aboutCharacter,' ').replace(/\b(?:fit(?:s|ting)?|suit(?:s|able|ed)?|match(?:es|ing)?|thematic(?:ally)?|theme|flavou?r)\b/gi,' ')
 const context=heard?.followUp?heard.memory.goal:''
 const personal=!!story&&(aboutCharacter.test(question)||!meaning(question).length&&!context)
 // Without permission to share, even the order of the spells offered to the AI must not hint at the story. A
 // question that is only about the story is then answered here, and any other question goes without the story.
 const kept=personal&&!!ask&&!share&&!meaning(asked).length
 const suits=personal&&(!ask||!!share||kept)?storyScores(spells,story):undefined
 // "What else?" leaves out the last suggestions, as long as something else fits.
 const search=(/** @type {string[]} */skip)=>shortlist(spells,suits?asked:question,max,caster,skip,focus,heard?.memory,context,suits)
 const others=shown.length&&(again||wantsOthers(question))?search([...exclude,...shown]):undefined
 const pool=others?.eligible.length?others:search(exclude)
 const language=replyLanguage(question,vocabulary(spells)),he=language==='Hebrew'
 const base={memory:heard?remembered(heard.memory):[],eligible:pool.eligible,filters:pool.filters,table:tableFilters(pool),language}
 if(offTopic(question,spells))return {...base,memory:before?remembered(before):[],filters:[],via:'catalog',ids:[],message:he
   ?'אני מכירה רק לחשים. אם זה קשור למשחק, ספרו לי מה הלחש אמור לעשות.'
   :'I only know spells. If this is about your game, tell me what the magic should do.'}
 if(thanks(question))return {...base,memory:before?remembered(before):[],filters:[],via:'catalog',ids:[],message:he?'בכיף! מה עוד הקסם צריך לעשות?':'You’re welcome! What else should the magic do?'}
 const named=namedSpell(pool.eligible,question)
 if(named)return {...base,via:'catalog',ids:[named.id],reasons:[catalogReason(named,language)],message:''}
 if(pool.direct){
   const ids=pool.eligible.map(s=>s.id)
   return {...base,via:'catalog',ids,message:ids.length?count(ids.length)+' in '+pool.listing:'No spells in '+pool.listing+' match your filters.'}
 }
 if(!pool.eligible.length)return {...base,via:'catalog',ids:[],message:he
   ?'אין בקטלוג לחש שעומד בכל המגבלות: '+pool.filters.join(' · ')+'. אפשר לוותר על אחת מהן?'
   :'No spell in this campaign fits every limit: '+pool.filters.join(' · ')+'. Can you relax one?'}
 const local=(failure,allowed=pool.eligible)=>{
   const hits=closest(spells,allowed,suits?asked:question,LOCAL,context,suits)
   return {...base,via:/** @type {const} */('local'),ids:hits,reasons:hits.map(id=>catalogReason(allowed.find(s=>s.id===id),language)),failure}
 }
 if(!ask)return local()
 if(kept)return {...local(),kept}

 const reply=await ask({question,...(context&&{earlier:context.slice(0,200)}),...(share&&{story:share.slice(0,STORY)}),character:pool.who,rules:pool.filters.join(' · ').slice(0,300),language,options:pool.options})
 if(reply?.failure==='stopped')return {...base,via:'local',ids:[],failure:'stopped'}
 if(reply?.failure||!Array.isArray(reply?.picks))return local(reply?.failure||'invalid_reply')
 // The AI may notice a limit code missed, but only one it can quote from the question.
 const extra=acceptLimits(reply.limits,question,pool.limits)
 const allowed=extra.length?pool.eligible.filter(s=>satisfies(s,extra)):pool.eligible
 const filters=[...base.filters,...limitLabels(extra)],table=tableFilters({...pool,limits:[...pool.limits,...extra]})
 const fitting=reply.picks.filter(p=>Number.isInteger(p?.index)&&pool.eligible[p.index]&&allowed.includes(pool.eligible[p.index]))
 // Leave out filler the AI itself says doesn't do the job, unless there is nothing better.
 const solid=fitting.filter(p=>!excused(p.why)),picks=(solid.length?solid:fitting).slice(0,4)
 if(!picks.length){
   if(reply.picks.length)return {...local('invalid_reply',allowed),filters,table}
   const message=typeof reply.message==='string'?reply.message.trim():''
   if(reply.kind==='unclear'&&pool.people.length){
     // Knowing the character is enough to suggest something, so never answer with only a question.
     const found=local(undefined,allowed)
     if(found.ids.length)return {...found,filters,table,message}
   }
   return message?{...base,filters,table,via:'ai',ids:[],message}:local('invalid_reply',allowed)
 }
 const chosen=picks.map(p=>pool.eligible[p.index])
 // Further matches the AI only named. They have no explanation, so there is nothing to check but the limits.
 const more=(Array.isArray(reply.more)?reply.more:[]).map(i=>Number.isInteger(i)?pool.eligible[i]:undefined).filter(s=>s&&allowed.includes(s)&&!chosen.includes(s))
 const checked=picks.map((p,i)=>groundedReason(p,chosen[i],question,language))
 return {...base,filters,table,via:'ai',ids:[...new Set([...chosen,...more].map(s=>s.id))],reasons:checked.map(c=>c.reason),problems:checked.map(c=>c.problem).filter(Boolean),links:share?picks.map(p=>looks(p.link)):undefined,message:''}
}
/** A link to the story is flavor. Anything that sounds like a rule is left out. */
const looks=link=>typeof link==='string'&&link.trim()&&!/\d|\b(?:damage|saving throw|advantage|hit points?|armor class|AC|DC|bonus|resistan\w+|immun\w+|נזק|הצלה)\b/i.test(link)?link.trim().slice(0,240):undefined
