import {find,shortlist} from './finder.mjs'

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

/** Ask the Netlify function. Resolves to {picks,message} or {failure}; it never throws. */
export async function askServer(body,send=fetch){
 try{
   const response=await send('/api/beeatrice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)})
   const data=await response.json().catch(()=>null)
   if(!response.ok)return {failure:failureCode(response.status,data?.code)}
   return data||{failure:'invalid_reply'}
 }catch(error){return {failure:error?.name==='TimeoutError'?'timeout':'network'}}
}

/**
 * Answer one question. Filters the active catalog, asks the AI when `ask` is given, checks its reply, and
 * otherwise uses the on-device finder. The site and the benchmark share this path.
 * @param {{spells:any[],question:string,max?:number,caster?:string,exclude?:string[],focus?:boolean,ask?:(body:any)=>Promise<any>}} request
 * @returns {Promise<{via:'ai'|'catalog'|'local',ids:string[],filters:string[],pool:any,reasons?:string[],message?:string,intent?:string,failure?:string}>}
 */
export async function recommend({spells,question,max=9,caster='',exclude=[],focus=false,ask}){
 const pool=shortlist(spells,question,max,caster,/** @type {any} */(exclude),focus)
 const base={pool,filters:[pool.caster||'All classes','≤ '+pool.cap,pool.noFocus?'No concentration':'',pool.filters].filter(Boolean)}
 if(pool.listing){
   const ids=pool.eligible.map(s=>s.id)
   return {...base,via:'catalog',ids,message:ids.length?ids.length+' matching spell'+(ids.length===1?'':'s')+' in '+pool.listing:'No spells in '+pool.listing+' match your filters.'}
 }
 let failure
 if(ask&&pool.options.length){
   const reply=await ask({question,options:pool.options})
   const {picks,message}=reply
   if(Array.isArray(picks)&&picks.length<=3&&typeof message==='string'&&(picks.length||message)&&
     picks.every(p=>Number.isInteger(p?.index)&&pool.eligible[p.index]&&typeof p.reason==='string'))
     return {...base,via:'ai',ids:picks.map(p=>pool.eligible[p.index].id),reasons:picks.map(p=>p.reason),message}
   failure=reply.failure||'invalid_reply'
 }
 const local=find(pool.eligible,question,{},pool.cap,pool.caster,/** @type {any} */(exclude),focus)
 return {...base,via:'local',ids:local.hits,intent:/** @type {string|undefined} */(local.intent),failure}
}
