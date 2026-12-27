// On-device search over the spell catalog: BM25 word ranking over weighted fields, with English and Hebrew
// everyday words mapped to what spells do. It runs in a few milliseconds and needs no model download.
import uses from '../data/spell-uses.json' with {type:'json'}
import everyday from '../data/everyday-terms.json' with {type:'json'}
import hebrew from '../data/hebrew-terms.json' with {type:'json'}

const stop=new Set(`a an the and or but if so of to in on at by for from with without into onto over under up out off about as is are was were be been being am do does did done have has had having i im ive id ill me my mine myself we our ours us you your yours he him his she her hers it its they them their theirs this that these those who whom which what whats when where why how can cant could would should will wont shall may might must not no nor none dont doesnt didnt isnt arent there here then than too very just also only even still some any all each every both few more most other another such same own again once
want wants wanted need needs needed like likes please give gimme show find tell let lets get gets getting got go goes going make makes making made use uses using used cast casts casting spell spells magic magical level lvl class character player play playing party's something someone somebody anything thing things way ways really good best great better nice cool help helps suggest recommend looking look looks idea ideas know think feel feels try trying keep keeps put take takes come comes say says one two three thats theres lot lots bit kind sort maybe actually currently already now im id because while during after before until since against between through instead except besides
around everything everyone everybody whole big much many main start end own time times first next last new old turn turns round rounds dnd d&d wizard's
meant sorry cheaper lower higher levelled leveled leveling enemy enemies creature monster maybe instead fight fighting avoids forget hear heard fine okay
option options other others else alternative alternatives anymore again longer needed necessary matter matters thanks thank please quieter than then work works working worked spend spending too also even just only still sure yes rather rd th st nd
`.split(/\s+/).filter(Boolean))
// These carry meaning on their own even though they look like filler.
for(const word of ['time','old','help'])stop.delete(word)

const classNames=/\b(?:artificer|bard|cleric|druid|paladin|ranger|sorcerer|sorceress|warlock|wizard|fighter|rogue|monk|barbarian)s?\b/g
// Limits are applied by code before ranking, so their words would only attract spells that mention them.
const limitWords=/\b(?:(?:i |we )?(?:can(?:'t|not)?|can not|unable to) (?:speak|talk)\b(?! (?:to|with))|concentrat\w+|(?:verbal|somatic|material|costly|expensive) components?|components?|materials?|(?:bonus )?actions?|reactions?|saving throws?|saves?|cantrips?|rituals?|slots?|abjuration|conjuration|divination|enchantment|evocation|transmutation)\b/g
const phrases=everyday.map(([pattern,words])=>/** @type {[RegExp,string]} */([new RegExp('\\b(?:'+pattern+')\\b','g'),words]))
const irregular={lying:'lie',lies:'lie',dying:'dying',mice:'mouse',booming:'boomblade',wolves:'wolf',undead:'undead',thieves:'thief',knives:'knife',frozen:'freez',broke:'broken',fell:'fall',hid:'hide',ran:'run',flew:'fly',flies:'fly',flight:'fly',spoke:'speak',healer:'heal'}

/** A light stemmer: enough to join "teleports", "teleported" and "teleporting". */
export function stem(word){
 if(irregular[word])word=irregular[word]
 if(word.length<4)return word
 let w=word.replace(/'s$/,'')
 w=w.replace(/iest$|ier$/,'y').replace(/(?:sses)$/,'ss').replace(/ies$/,'y').replace(/([^su])s$/,'$1')
 if(w.length>5)w=w.replace(/(?:ation|ition)$/,'at').replace(/(?:ingly|edly|fully)$/,'').replace(/ness$/,'').replace(/ment$/,'').replace(/(?:sive|sion)$/,'s').replace(/(?:ense|end)$/,'en').replace(/ly$/,'')
 if(w.length>4)w=w.replace(/(?:ing|ed|er)$/,'').replace(/([bdfgklmnprt])\1$/,'$1')
 if(w.length>3)w=w.replace(/[ey]$/,'')
 return w
}
export const tokens=text=>(text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").match(/[a-z][a-z']*/g)||[])
 .map(w=>w.replace(/'/g,'')).filter(w=>w.length>1&&!stop.has(w)).map(stem)

/** Everyday Hebrew words, mapped to the English words spells are indexed under. */
/** "Without fire" and "forget the ice" in Hebrew. */
const negatedHebrew=/(?<![א-ת])(?:בלי|ללא|במקום|תשכחי?|תעזבי?|עזבי?|נשכח|שכחי?)\s+(?:את\s+|מ(?=ה))?[א-ת]+(?:\s+(?:או|ו)\s*[א-ת]+)?/g
export function fromHebrew(question){
 const out=[]
 for(const word of question.replace(negatedHebrew,' ').match(/[א-ת]+(?:['"׳״][א-ת]+)*/g)||[]){
   // Hebrew joins "and", "the", "in" and similar to the word. Try the word as written before removing them.
   for(const form of new Set([word,...[1,2,3].filter(n=>word.length-n>=2&&/^[והבכלמש]+$/.test(word.slice(0,n))).map(n=>word.slice(n))])){
     const hit=hebrewTerms.find(([pattern])=>pattern.test(form))
     if(hit){out.push(hit[1]);break}
   }
 }
 return out.join(' ')
}
const hebrewTerms=hebrew.map(([stems,english])=>/** @type {[RegExp,string]} */([new RegExp('^(?:'+stems+')$'),english]))

// Field weights. Curated everyday uses matter as much as the name. Rules text is long and noisy.
const weights={name:3,uses:2.6,summary:1.6,facts:1.2,text:0.35}
const K=1.4,B=0.5,EVEN=0.15
// Slang counts a little less than the player's own words. Handbook spells are the ones most tables can use.
// Verbs that say little about the effect on their own.
const vague=new Map(['control','creat','help','party','protect','cross','friend','enemy','danger','attack','fight'].map(w=>[stem(w),w==='control'||w==='party'?0.3:0.7]))
// The topic so far counts for less as soon as the new message says something of its own.
const EARLIER=0.5
const SLANG=0.7,CORE=1.2,core=new Set(['XPHB','PHB'])
export const isCore=s=>core.has(s.source)
const cache=new WeakMap()
/** Curated words describe the published spell, so a spell the DM changed is indexed by its own text alone. */
function fieldsOf(s){
 const facts=[s.school,s.damage?.type,s.conditions,s.areaOfEffect,s.healing?'heal':'',s.summons?'summon':'',s.ritual?'ritual':''].flat().filter(Boolean).join(' ')
 return {name:[s.name,...(s.aliases||[])].join(' '),uses:s.modified?'':uses[s.id]?.[1]||'',summary:s.summary||'',facts,text:s.description||''}
}
/** What a spell does, as role letters: D damage, H healing, C crowd control and so on. */
export const roles=s=>s.modified?'':uses[s.id]?.[0]||''
/** Word index for one catalog. Kept for as long as the catalog array is in use. */
export function wordIndex(spells){
 let index=cache.get(spells)
 if(index)return index
 const postings=new Map()
 const average=Object.fromEntries(Object.keys(weights).map(f=>[f,0]))
 const docs=spells.map(s=>Object.fromEntries(Object.entries(fieldsOf(s)).map(([f,t])=>{const list=tokens(t);average[f]+=list.length/spells.length;return [f,list]})))
 docs.forEach((doc,i)=>{
   const counts=new Map()
   for(const [f,list] of Object.entries(doc)){
     const b=f==='uses'?EVEN:B,scale=weights[f]/(1-b+b*list.length/(average[f]||1))
     for(const t of new Set(list)){
       const n=list.reduce((c,x)=>c+(x===t?1:0),0)
       counts.set(t,(counts.get(t)||0)+scale*(f==='text'?Math.min(n,3):Math.min(n,2)))
     }
   }
   for(const [t,tf] of counts){if(!postings.has(t))postings.set(t,[]);postings.get(t).push([i,tf])}
 })
 index={spells,postings,size:spells.length}
 cache.set(spells,index)
 return index
}
const idf=(index,t)=>{const n=index.postings.get(t)?.length||0;return Math.log(1+(index.size-n+0.5)/(n+0.5))}
/** A word the catalog doesn't know may be a typo of one it does. */
function nearest(index,t){
 if(index.postings.has(t))return t
 if(t.length<5)return undefined
 for(const known of index.postings.keys())if(known[0]===t[0]&&Math.abs(known.length-t.length)<=1&&oneEdit(known,t))return known
 return undefined
}
function oneEdit(a,b){
 if(a.length>b.length)[a,b]=[b,a]
 let i=0;while(i<a.length&&a[i]===b[i])i++
 return a.length===b.length?a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2)):a.slice(i)===b.slice(i+1)
}
/** Words the player ruled out must not attract the spells they describe. */
const negated=/\b(?:no|not|without|avoid(?:ing)?|instead of|forget(?: about)?|immune to|resistant to|hates?|never|don't (?:want|like|need)|isn't|besides|except)\s+(?:(?:any|the|a|an|using|use|to|be|doing|dealing|raises?|really)\s+)*[\w'-]+(?:\s+(?:or|and)\s+(?:an?\s+)?[\w'-]+(?=\s*(?:$|[.,!?])))?/g

/** The words of a question that carry its goal, without the class, the limits and anything ruled out. */
const goalText=text=>text.replace(/\bhelp (?:me|us)\b/g,' ').replace(negated,' ').replace(classNames,' ').replace(limitWords,' ')
export function meaning(question){
 const text=question.toLowerCase().replace(/[’‘]/g,"'")
 const slang=phrases.filter(([pattern])=>text.search(pattern)>=0).map(p=>p[1]).join(' ')
 return [...new Set((goalText(text)+' '+slang+' '+fromHebrew(question)).match(/[a-z][a-z']+/g)||[])].filter(w=>tokens(w).length)
}

/**
 * BM25 scores by spell ID. `seen` is the share of the question's meaning that the catalog knows at all:
 * near zero for gibberish and unrelated topics.
 */
export function wordScores(spells,question,extra=''){
 const index=wordIndex(spells)
 const text=question.toLowerCase().replace(/[’‘]/g,"'")
 const plain=goalText(text)
 const main=tokens(plain),slang=tokens(phrases.filter(([pattern])=>text.search(pattern)>=0).map(p=>p[1]).join(' ')),hebrewWords=tokens(fromHebrew(question)),more=tokens(extra)
 const terms=new Map()
 // Slang the word list explains, such as "nope out", is not an unknown word.
 const explained=new Set(phrases.flatMap(([pattern])=>text.match(pattern)||[]).flatMap(tokens))
 let known=0,total=0
 for(const [list,weight] of /** @type {[string[],number][]} */([[main,1],[hebrewWords,1],[slang,SLANG],[more,main.length+hebrewWords.length?EARLIER:1]]))for(const raw of list){
   const t=nearest(index,raw)
   if(weight===1&&(t||!explained.has(raw)))total+=t?idf(index,t):6
   else if(weight===1){known+=3;total+=3}
   if(!t)continue
   if(weight===1)known+=idf(index,t)
   terms.set(t,Math.max(terms.get(t)||0,weight))
 }
 const scores=new Map()
 for(const [t,weight] of terms){
   const value=idf(index,t)*weight*(vague.get(t)||1)
   for(const [i,tf] of index.postings.get(t)){
     const id=spells[i].id
     scores.set(id,(scores.get(id)||0)+value*tf*(K+1)/(tf+K))
   }
 }
 // Without a stated level a modest spell is more likely to be castable, unless the player asks for the strongest.
 const lean=/\b(?:strongest|biggest|most (?:powerful|devastating)|ultimate|highest)\b|הכי (?:חזק|הרסני|מפחיד)/.test(text)?0.03:-0.02
 // "Not undead" also means not Summon Undead.
 const unwanted=new Set([...text.matchAll(negated)].flatMap(m=>tokens(m[0])))
 if(unwanted.size)for(const s of spells)if(scores.has(s.id)&&tokens(s.name).some(t=>unwanted.has(t)))scores.set(s.id,scores.get(s.id)*0.2)
 for(const s of spells)if(scores.has(s.id))scores.set(s.id,scores.get(s.id)*(core.has(s.source)?CORE:1)*(1+lean*s.level))
 return {scores,seen:total?known/total:0}
}

/**
 * How well each spell suits a story, from 0 to 1. Each clause votes on its own, so one repeated idea can't
 * crowd out the rest, and clauses that say nothing about magic count for little.
 */
export function storyScores(spells,story){
 const out=new Map(),strong=9
 for(const clause of story.slice(0,12000).split(/[.!?;,\n]+|\b(?:and|who|but|because)\b/).filter(c=>meaning(c).length).slice(0,120)){
   const {scores,seen}=wordScores(spells,clause)
   const best=Math.max(0,...scores.values())
   if(!best||seen<0.4)continue
   const weight=Math.min(1,best/strong)/best
   for(const [id,score] of scores){
     const now=score*weight,had=out.get(id)||0
     // Matching a second idea helps, but less than matching one idea well.
     out.set(id,Math.max(now,had)+0.3*Math.min(now,had))
   }
 }
 return out
}
