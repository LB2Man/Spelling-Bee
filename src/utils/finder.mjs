import {classes,clean,limitLabels,readRequest,sourceQuery} from './request.mjs'
import {partners} from './combos.mjs'
import {isCore,roles,wordScores} from './search.mjs'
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

// Below this share of recognized words a question is most likely not about spells.
const FAMILIAR=0.25
// Weaker matches than this share of the best one are left out, so a short honest list beats a full one.
const CLOSE=0.5
// A spell that works with the one named in the question counts about as much as the best word match.
const PARTNER=1.2
/** Best on-device matches first. Every eligible spell is already allowed; this only orders them. */
function rank(spells,eligible,question,context='',suits=/** @type {Map<string,number>|undefined} */(undefined)){
 const {scores,seen}=wordScores(spells,question,context)
 const q=' '+question.toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z0-9' -]/g,' ')+' '
 const hits=[],top=suits?Math.max(1,...scores.values()):1
 // "What goes well with Web?" asks for partners of Web, not for Web itself.
 const pair=partners(spells,question),peak=pair?Math.max(1,...scores.values())/top:0
 for(const s of eligible){
   if(pair?.named.includes(s.id))continue
   const exact=q.includes(' '+s.name.toLowerCase()+' ')&&(s.name.includes(' ')||q.trim().split(' ').length<4)
   const score=(scores.get(s.id)||0)/top+(suits?.get(s.id)||0)+(exact?100:0)+peak*PARTNER*Math.max(0,pair?.fits.get(s.id)||0)
   if(score>0)hits.push({s,score})
 }
 return {seen,hits:hits.sort((a,b)=>b.score-a.score||a.s.level-b.s.level||a.s.name.localeCompare(b.s.name))}
}

export function find(spells,question,max=9,selected='',exclude=/** @type {string[]} */([]),focus=false,count=3,context=''){
 const {eligible,caster,cap,limits}=readRequest(spells,question,{caster:selected,max,exclude,focus})
 return {caster,cap,noFocus:limits.some(l=>l.type==='noConcentration'),hits:closest(spells,eligible,question,count,context)}
}
// "I want big damage" rules out spells that deal none, and "without killing them" those that do. Only the on-device
// answer uses this: the AI reads the sentence itself.
const hurts=/\b(?:big|huge|steady|more|most|high|heavy|massive|good|reliable|some|deals?|does|do|dealing|lots? of|max(?:imum)?) (?:\w+ ){0,2}damage\b|הרבה נזק|נזק (?:גדול|גבוה|רציני)/,shields=/\b(?:reduce|avoid|prevent|absorb|resist|take|takes|taking|less|no|without|against|half) (?:\w+ ){0,3}damage\b/
const gentle=/\b(?:without (?:actually )?(?:killing|hurting|harming)|(?:don't|do not|not) (?:want to )?(?:kill|hurt|harm)|non-?lethal(?:ly)?|(?:take|capture) \w+ alive)\b|בלי להרוג/
function fitting(spells,question){
 const q=question.toLowerCase().replace(/[’‘]/g,"'")
 const kept=gentle.test(q)?spells.filter(s=>!s.damage):hurts.test(q)&&!shields.test(q)?spells.filter(s=>s.damage):spells
 return kept.length?kept:spells
}
/** IDs of the closest matches, or none when the question isn't about anything the catalog knows. */
export function closest(spells,eligible,question,count,context='',suits=/** @type {Map<string,number>|undefined} */(undefined)){
 const few=eligible.length<spells.length
 eligible=fitting(eligible,question)
 let {seen,hits}=rank(spells,eligible,question,context,suits)
 const known=few
 // A character without a stated goal still gets a varied start.
 if(!hits.length&&known)hits=rank(spells,eligible,'protect escape crowd damage').hits
 return !hits.length||seen<FAMILIAR&&!known&&!suits?[]:hits.filter(h=>h.score>=hits[0].score*CLOSE).slice(0,count).map(h=>h.s.id)
}

// Likely matches get their rules text. The rest keep a one-line effect, so unusual ideas stay possible.
const DETAILED=40
// In the benchmark the best 200 always include an acceptable spell, and 77 to 90% of all acceptable ones.
// More would only cost tokens and time.
const OFFERED=200
function evidence(s,detailed,brief){
 const effect=s.modified?s.description||s.summary:s.summary||s.description||''
 if(!detailed)return (effect+(brief>90&&s.description&&s.description!==effect?' '+s.description:'')).replace(/\s+/g,' ').slice(0,brief)
 const facts=[s.source,...Object.keys(s.alsoIn||{}),s.school,s.castingTime,s.range,s.duration,s.ritual?'ritual':'',
   s.damage?.dice,s.damage?.type,s.areaOfEffect,s.modified?'DM override':''].filter(Boolean).join('|')
 return (facts+' '+effect+(effect!==s.description&&s.description?' '+s.description:'')).replace(/\s+/g,' ').slice(0,460)
}

/** Everything code knows about a question: allowed spells, applied limits and the table for the AI. */
export function shortlist(spells,question,max=9,selected='',exclude=/** @type {string[]} */([]),focus=false,memory=/** @type {any} */(undefined),context='',suits=/** @type {Map<string,number>|undefined} */(undefined)){
 const request=readRequest(spells,question,{caster:selected,max,exclude,focus,memory})
 const {limits,labels}=request
 let {eligible}=request
 const {code,rest:asked}=sourceQuery(question)
 const stated=limits.filter(l=>l.type!=='book')
 const q=question.toLowerCase()
 const direct=!context&&!suits&&(wantsBook(asked)||stated.length>0&&/^(?:list|which|show|what|how many|all|give me)\b/.test(q)&&
   !removeFilters(clean(q)).replace(classWords,' ').replace(/\b(list|which|show|what|how|many|all|give|me|are|the|spells?|level|lvl|without|no|concentration|for|can|i|cast|as|a|an|of|\d+)\b/g,' ').trim()||
   stated.length>0&&!removeFilters(clean(q)).replace(classWords,' ').replace(/\b(spells?|level|lvl|the|\d+)\b/g,' ').trim()&&!/[א-ת]/.test(q))
 const base={...request,noFocus:limits.some(l=>l.type==='noConcentration'),filters:labels}
 if(direct||!eligible.length){
   eligible=[...eligible].sort((a,b)=>a.level-b.level||a.name.localeCompare(b.name))
   return {...base,eligible,options:[],listing:code?labels.find(l=>l===sourceTitle(limits))||'the catalog':'the catalog',direct}
 }
 const ranked=rank(spells,eligible,question,context,suits).hits.map(h=>h.s),top=ranked.slice(0,DETAILED),listed=new Set(ranked)
 // Spells that do the same kind of thing as the best matches come before weak word matches and the rest.
 const kinds=[...new Set(ranked.slice(0,5).flatMap(s=>[...roles(s)]))],alike=s=>kinds.some(k=>roles(s).includes(k))
 const rest=[...ranked.slice(DETAILED),...eligible.filter(s=>!listed.has(s)&&isCore(s)),...eligible.filter(s=>!listed.has(s)&&!isCore(s))]
 eligible=[...top,...rest.filter(alike),...rest.filter(s=>!alike(s))]
 const brief=eligible.length>250?90:170
 const options=eligible.slice(0,OFFERED).map((s,i)=>[s.name.slice(0,100),s.level,Number(!!s.concentration),evidence(s,i<DETAILED,brief)])
 return {...base,eligible,options,listing:undefined,direct:false}
}
const sourceTitle=limits=>limitLabels(limits.filter(l=>l.type==='book'))[0]
