// Compares an AI explanation with the spell's own record. Anything the record doesn't support is not shown.
import {clean,damageTypes,writtenIn} from './request.mjs'

const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
const digits=text=>text.toLowerCase().replace(/(\d),(?=\d{3})/g,'$1').match(/\d+d\d+|\d+/g)||[]
// "One" is too common in ordinary phrases to count as a rules number.
const spelled=(text,from=2)=>words.flatMap((w,i)=>i>=from&&new RegExp('\\b'+w+'\\b','i').test(text)?[String(i)]:[])
const denied=/(?:\b(?:no|not|never|without|instead of|rather than|unlike|avoid(?:s|ing)?|cannot)\b|n['’]t\b|(?<![א-ת])(?:בלי|ללא|לא|אינו|במקום)(?![א-ת]))[^.;]{0,22}$/i

/** Effects an explanation may claim, and the words in a spell's record that support each one. */
const effects=[
 [/\bblind(?:ed|s|ing)?\b|מעוור|עיוור/,/blind/],[/\bcharm(?:ed|s|ing)?\b|מוקסמ|מקסימ(?!ו|ל)/,/charm/],[/\bdeafen/,/deaf/],
 [/\bfrightened\b|\bfrightens?\b|מבוהל|מופחד/,/fright|fear|scare|panick|terrif|flee/],[/\bgrappl/,/grappl/],[/\bincapacitat/,/incapacitat|stunned|paralyz|unconscious|asleep/],
 [/\binvisib|בלתי נרא/,/invisib|unseen/],[/\bparaly[sz]|משתק|משותק/,/paralyz/],[/\bpetrif/,/petrif|stone/],[/\bpoisoned\b/,/poison/],[/\bprone\b/,/prone/],
 [/\brestrain(?:ed|s|ing)?\b|מרותק|מרתק/,/restrain|speed to zero|speed (?:is|becomes) 0|immobil|trap/],[/\bstun(?:ned|s|ning)?\b|מהמם|המום/,/stun/],[/\bunconscious\b|\basleep\b|מרדים/,/unconscious|sleep/],
 [/\bpush(?:es|ed|ing)?\b|\bknock\w* (?:\w+ ){0,2}(?:back|away)|\bshov(?:e|es|ing)\b|\bhurl|\bfling|\bflung|להדוף|הודפ|מהדף|הדיפ|מרחיק|הרחק|דוחפ|דוחה/,/push|hurl|fling|flung|shove|knock\w* (?:back|away)|thrown|repel|move (?:it|the target|the creature|them|a creature|creatures)/],
 [/\bpull(?:s|ed|ing)?\b|\bdrag(?:s|ged|ging)?\b|מושכ|גורר/,/pull|drag|yank|toward you|draw/],
 [/\bteleport|משתגר|להשתגר|לשגר|שיגור|משגר/,/teleport|transport|swap|portal|instantly .{0,20}(?:appear|move)/],
 [/\bheal(?:s|ed|ing)?\b|\brestor\w+ (?:\w+ ){0,3}hit points|\bregain|מרפא|ריפוי|לרפא/,/regain|heal|restor\w* .{0,30}hit point|hit points? (?:maximum|increase)/],
 [/\bfl(?:y|ying|ight)\b|מעופפ|לעוף/,/\bfl(?:y|ying|ight|ies)\b|hover|levitat|aloft/],
 [/(?<!dis)\badvantage on|יתרון ב/,/(?<!dis)advantage/],[/\bdisadvantage\b|חיסרון/,/disadvantage/],
 [/\b(?:ac|armor class)\b|דרגת שריון/,/\bac\b|armor class/],[/\btemporary hit points\b|נקודות פגיעה זמניות/,/temporary hit points|temporary hp/],
 [/\bresistance (?:to|against)\b/,/resist/],[/\bcritical hits?\b/,/critical|paralyz|unconscious/],[/\bbonus action\b|פעולת ה?בונוס/,/bonus action/],[/\breaction\b|כתגובה/,/reaction/],
 [/\britual\b|כריטואל/,/ritual/],
 // Picking targets or sparing friends inside an area needs explicit permission in the rules.
 [/\bonly (?:your |the )?(?:enemies|foes|hostile)|\bonly (?:the )?(?:enemies|creatures|targets) you choose|\b(?:without (?:harming|hurting|hitting|affecting)|spar(?:e|es|ing)|avoid(?:s|ing)?|exclud\w+) (?:your |the |any )?(?:allies|friends|party|teammates|companions)|(?:בלי|מבלי) לפגוע ב?(?:חבר|בעלי ברית)/,
   /of your choice|you (?:choose|designate)|chosen|choose (?:any|which|creature|up)|each enem|hostile|unfriendly|friendly/],
 [/\b(?:block|break|cut|obscur)\w* (?:off )?(?:the |their |its |all |your )?(?:line of sight|vision|sight|view)/,/obscur|opaque|block[^.]{0,25}(?:sight|vision)|blind|darkness|\bfog/],
 [/\b(?:automatically|always|never) (?:hits?|miss(?:es)?)|\bcan(?:'|’)?t miss|\bunerring/,/automatic|unerring|darts?/],
 [/\bguarantee|\bcertain to\b|\bimpossible to resist|מבטיח(?:ה)? (?:ש|הצלחה)/,/(?!)/]
]
const types=Object.fromEntries(damageTypes.map(t=>[t.toLowerCase(),0]))
const hebrewTypes={'אש':'fire','קור':'cold','ברק':'lightning','רעם':'thunder','חומצה':'acid','רעל':'poison','נקרוטי':'necrotic','נפשי':'psychic','קורן':'radiant','כוח':'force'}
/** False statements that something is NOT needed. */
const freedoms=[
 [/\b(?:without|no|not? (?:need|require|use)s?|(?:doesn['’]t|does not) (?:need|require|use))(?: \w+){0,3}? concentrat|(?:בלי|ללא|לא דורש(?:ת)?|לא צריך|אינו דורש)(?: צורך ב?)? ?(?:ב)?ריכוז/i,s=>!s.concentration],
 [/\b(?:without|no|not? (?:need|require)s?)\b[^.,;]{0,30}\b(?:costly|expensive|pricey)|(?:בלי|ללא)[^.,;]{0,16}(?:יקר)/i,s=>!s.components?.cost],
 [/\b(?:without|no) (?:a |any )?(?:saving throw|save)\b|(?:בלי|ללא) (?:גלגול )?הצלה/i,s=>!s.savingThrow?.length],
 [/\b(?:without|no) (?:a |any )?(?:verbal|speaking|talking)/i,s=>!s.components?.verbal],
 [/\bwithout (?:\w+ ){0,3}(?:sounds?|noise|speak(?:ing)?)\b/i,s=>!s.components?.verbal],
 [/\b(?:without|no) (?:a |any )?somatic/i,s=>!s.components?.somatic],
 [/\b(?:without|no) (?:a |any )?(?:dealing |doing |causing )?(?:damage|harm)\b/i,s=>!s.damage]
]
const record=s=>[s.name,s.school,s.castingTime,s.range,s.duration,s.ritual?'ritual':'',s.concentration?'concentration':'',s.areaOfEffect,s.damage?.dice,[].concat(s.damage?.type||[]).join(' '),
 s.components?.cost||'',s.components?.description,[].concat(s.conditions||[]).join(' '),[].concat(s.savingThrow||[]).join(' '),s.trigger,s.summary,s.description,s.higherLevels].join(' \n ')

/** The player may describe a state themselves ("I'm grappled"). Repeating it is fine; saying the spell causes it is not. */
const states=/grappl|restrain|blind|charm|frighten|paraly[sz]|petrif|poisoned|stun|prone|unconscious|asleep/
function repeats(said,at,word,question){
 const state=word.match(states)?.[0]
 const asked=question.toLowerCase().replace(/hold (?:person|monster)/,'$& paralyzed')
 if(!state||!asked.includes(state))return false
 const causes=new RegExp('\\b(?:makes?|making|leav\\w+|render\\w*|caus\\w+|inflict\\w*|impos\\w+|becom\\w+|knock\\w*|can|will|to|which|that|spell|it|and)\\b(?: \\w+){0,3} $')
 // "grappled enemy" and "the grapple" describe the situation. "It grapples the target" is a claim.
 return /(?:ed|n|e|ing|prone|asleep|unconscious)$/.test(word+(said.slice(at+word.length).match(/^[a-z]*/)?.[0]||''))&&!causes.test(said.slice(0,at))
}
/** An explanation that starts by admitting the spell doesn't do the job. */
export const excused=why=>/^(?:while|although|though|even though)\b[^,]{0,60}(?:\b(?:not|cannot)\b|n['’]t\b)|^(?:למרות ש|אמנם )[^,]{0,40}(?<![א-ת])(?:לא|אינו|אינה)(?![א-ת])/i.test(String(why||'').trim())

/** First unsupported statement in an explanation, or '' when everything checks out. */
export function unsupported(reason,s,question=''){
 const text=record(s).toLowerCase(),said=reason.toLowerCase()
 const known=new Set([String(s.level),...digits(text+' '+question),...spelled(text+' '+question,0)])
 const number=[...digits(said),...spelled(said)].find(n=>!known.has(n))
 if(number)return 'number '+number
 for(const [claim,true_] of freedoms)if(claim.test(reason)&&!true_(s))return 'freedom '+reason.match(claim)[0]
 if(!s.concentration&&/\b(?:requires|needs|uses|takes)(?: your)? concentration|(?<!לא |אינו )דורש(?:ת)? ריכוז/i.test(reason))return 'concentration'
 for(const [claim,support] of effects){
   for(const m of said.matchAll(new RegExp(claim.source,'g')))
     if(!denied.test(said.slice(0,m.index))&&!support.test(text)&&!repeats(said,m.index,m[0],question))return 'effect '+m[0]
 }
 for(const m of said.matchAll(/\b([a-z]+)(?:,? (?:and|or) ([a-z]+))? damage\b/g))
   for(const type of [m[1],m[2]])if(type in types&&!denied.test(said.slice(0,m.index))&&!text.includes(type))return 'type '+type
 for(const m of said.matchAll(/נזק (?:מסוג |של )?([א-ת]+)/g))if(hebrewTypes[m[1]]&&!text.includes(hebrewTypes[m[1]]))return 'type '+hebrewTypes[m[1]]
 if(/\b(?:deals?|dealing|inflicts?|inflicting)\b[^.;]{0,30}\bdamage\b|גורם נזק|מסב נזק/.test(said)&&!denied.test(said.slice(0,said.search(/\b(?:deal|inflict)|גורם|מסב/)))&&!s.damage&&!/damage/.test(text))return 'damage'
 // "Needs a charmed target first" is wrong when the spell itself causes the condition.
 const first=said.match(/\brequires?\b[^.;]{0,30}\b(charmed|incapacitated|restrained|frightened|prone|unconscious|willing)\b/)?.[1]
 if(first&&!new RegExp('(?:must|only|already|is|willing)[^.]{0,30}'+first).test(text)&&!(first==='willing'&&text.includes('willing')))return 'condition first '+first
 if(first&&first!=='willing'&&/\bon a failed save[^.]*\b(?:charmed|incapacitated)/.test(text))return 'condition first '+first
 return ''
}

/** Does the quoted evidence really come from the spell's record? Small copying slips are tolerated. */
export function quoted(quote,s){
 const wanted=clean(String(quote||'')).split(' ').filter(Boolean)
 if(wanted.length<2)return false
 const text=clean(record(s))
 if(text.includes(wanted.join(' ')))return true
 const have=new Set(text.split(' '))
 return wanted.length>=4&&wanted.filter(w=>have.has(w)).length/wanted.length>=0.85
}

const heTimes={Action:'פעולה','Bonus Action':'פעולת בונוס',Reaction:'תגובה'}
/** A short description taken only from the catalog. */
export function catalogReason(s,language){
 if(language!=='Hebrew')return s.summary||s.description?.slice(0,160)||''
 const types=[].concat(s.damage?.type||[]).map(t=>Object.keys(hebrewTypes).find(h=>hebrewTypes[h]===t.toLowerCase())||t).join(', ')
 const range=/^(\d+) feet$/.exec(s.range||'')
 return [s.level?'לחש רמה '+s.level:'קנטריפ',heTimes[s.castingTime]||'',range?'טווח '+range[1]+' רגל':'',
   s.damage?'גורם נזק'+(types?' ('+types+')':'')+(s.damage.dice?' '+s.damage.dice:''):'',s.concentration?'דורש ריכוז':'בלי ריכוז'].filter(Boolean).join(' · ')+'. התיאור המלא נמצא בכרטיס.'
}
/** The AI's sentence when it is supported and in the right language, otherwise the catalog's own words. */
export function groundedReason({why,quote},s,question,language){
 const text=typeof why==='string'?why.trim().slice(0,350):''
 const other=text&&writtenIn(text)
 // A sentence without an end was cut off, for example by a quotation mark inside a Hebrew abbreviation.
 const problem=!text?'empty':!/[.!?…]['"’”)]*$/.test(text)?'cut off':!quoted(quote,s)?'quote':other&&!language.startsWith('the ')&&other!==language?'language':unsupported(text,s,question)
 return problem?{reason:catalogReason(s,language),problem}:{reason:text,problem:''}
}
