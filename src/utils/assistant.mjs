import {find,shortlist} from './finder.mjs'
import {cleanIntent} from './intent.mjs'
import {candidateOptions,checkedReason,plan} from './candidates.mjs'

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

/** Send one step to the Netlify function. Resolves to its reply or {failure}; it never throws. */
export async function askServer(body,send=fetch){
 try{
   const response=await send('/api/beeatrice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)})
   const data=await response.json().catch(()=>null)
   if(!response.ok)return {failure:failureCode(response.status,data?.code)}
   return data||{failure:'invalid_reply'}
 }catch(error){return {failure:error?.name==='TimeoutError'?'timeout':'network'}}
}

const isHebrew=text=>/[א-ת]/.test(text)
const count=n=>n+' matching spell'+(n===1?'':'s')

/**
 * Answer one question. The AI first turns the question into structured limits and ideas. Code applies the limits
 * to the active catalog and ranks about 30 candidates. A second AI call picks from those and explains, and code
 * checks its answer. Catalog lists and failures stay on the device. The site and the benchmark share this path.
 * @param {{spells:any[],question:string,max?:number,caster?:string,exclude?:string[],focus?:boolean,ask?:(body:any)=>Promise<any>}} request
 * @returns {Promise<{via:'ai'|'catalog'|'local',ids:string[],filters:string[],eligible:any[],candidates?:any[],reasons?:string[],unsupported?:number,message?:string,intent?:string,failure?:string}>}
 */
export async function recommend({spells,question,max=9,caster='',exclude=[],focus=false,ask}){
 const pool=shortlist(spells,question,max,caster,/** @type {any} */(exclude),focus)
 const base={eligible:pool.eligible,filters:[pool.caster||'All classes','≤ '+pool.cap,pool.noFocus?'No concentration':'',pool.filters].filter(Boolean)}
 if(pool.listing&&(pool.direct||!ask)){
   const ids=pool.eligible.map(s=>s.id)
   return {...base,via:'catalog',ids,message:ids.length?count(ids.length)+' in '+pool.listing:'No spells in '+pool.listing+' match your filters.'}
 }
 const local=(failure,from=pool,ai={})=>{
   const {hits,intent}=find(from.eligible,question,ai,from.cap,from.caster||'',/** @type {any} */(exclude),focus)
   return {...base,via:/** @type {const} */('local'),ids:hits,intent,failure}
 }
 if(!ask)return local()

 const settings=[caster,max<9?'up to spell level '+max:'',focus?'no concentration':''].filter(Boolean).join(', ')
 const understood=await ask({step:'understand',question,settings})
 const intent=understood?.failure?null:cleanIntent(understood)
 if(!intent)return local(understood?.failure||'invalid_reply')
 if(intent.kind!=='recommend'&&intent.message)return {...base,via:'ai',ids:[],message:intent.message}

 const planned=plan(spells,question,intent,{caster,max,exclude,focus})
 const {eligible,candidates,filters}=planned
 const found={eligible,candidates,filters}
 if(!candidates.length)return {...found,via:'catalog',ids:[],message:isHebrew(question)
   ?'אין בקטלוג לחש שעומד בכל המגבלות: '+filters.join(' · ')+'. אפשר לוותר על אחת מהן?'
   :'No spell in this campaign fits every limit: '+filters.join(' · ')+'. Can you relax one?'}
 const reply=await ask({step:'pick',question,settings:filters.join(' · ').slice(0,300),goal:intent.goal,options:candidateOptions(candidates)})
 const {picks,message}=reply||{}
 if(!Array.isArray(picks)||picks.length>3||typeof message!=='string'||!(picks.length||message)||
   !picks.every(p=>Number.isInteger(p?.index)&&candidates[p.index]&&typeof p.reason==='string'))
   return {...local(reply?.failure||'invalid_reply',planned,{names:intent.ideas,terms:intent.terms}),...found}
 const reasons=picks.map(p=>checkedReason(p.reason,candidates[p.index],question))
 return {...found,via:'ai',ids:picks.map(p=>candidates[p.index].id),reasons,unsupported:reasons.filter(r=>!r).length,message}
}
