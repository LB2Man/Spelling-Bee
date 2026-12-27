// Reads the parts of a question that code can know for certain: who is casting, what the player ruled out and
// which language to answer in. AI and on-device answers use the same result, so both follow the same rules.
import sources from '../data/sources.json' with {type:'json'}

export const damageTypes=['Acid','Bludgeoning','Cold','Fire','Force','Lightning','Necrotic','Piercing','Poison','Psychic','Radiant','Slashing','Thunder']
export const schools=['Abjuration','Conjuration','Divination','Enchantment','Evocation','Illusion','Necromancy','Transmutation']
export const castingTimes=['Action','Bonus Action','Reaction']
const list=v=>Array.isArray(v)?v:v?[v]:[]
const plain=text=>text.toLowerCase().replace(/[’‘`]/g,"'").replace(/[“”]/g,'"')
export const clean=text=>text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()

/* ---------- Characters ---------- */
// [name, English forms, Hebrew stems]. Warcraft classes count only with a level, since "mage" or "hunter" is often just flavor.
const classWords=[
 ['Artificer','artificers?','ממציאה?|ארטיפיסר'],['Bard','bards?','פייטנ?ית|פייטן|ברדית|ברד|בארד'],['Cleric','clerics?','כוהנת|כוהן|כהנת|כהן|קלריק'],
 ['Druid','druids?','דרואידית|דרואיד'],['Paladin','paladins?|pally','פלאדינית|פלאדין|פלדינית|פלדין'],['Ranger','rangers?','סיירת|סייר|ריינג\'?ר'],
 ['Sorcerer','sorcerers?|sorceress|sorc','מכשפה|מכשף|סורסרר'],['Warlock','warlocks?','וורלוקית|וורלוק'],
 ['Wizard','wizards?|wiz','אשפית|אשף|קוסמת|קוסם'],['Fighter','fighters?','לוחמת|לוחם'],['Rogue','rogues?','נוכלת|נוכל|רוג'],
 ['Monk','monks?','נזירה|נזיר'],['Barbarian','barbarians?','ברברית?'],
 ['Priest','priests?|priestess',''],['Mage','mages?',''],['Evoker','evokers?',''],['Death Knight','death knights?',''],['Demon Hunter','demon hunters?',''],['Hunter','hunters?','']
]
export const classes=classWords.slice(0,9).map(c=>c[0])
const martial=['Fighter','Rogue','Monk','Barbarian'],warcraft=['Priest','Mage','Evoker','Death Knight','Demon Hunter','Hunter']
const half=['Artificer','Ranger','Paladin','Death Knight','Demon Hunter','Hunter']
// Subclasses that cast from another class's list, a third as fast.
const thirds=[['Eldritch Knight','Fighter','Wizard',/eldritch knight|אביר(?:ת)? (?:אלדריץ'?|אלדריטש|קסום|קסומה)/],['Arcane Trickster','Rogue','Wizard',/arcane trickster|(?:טריקסטר|נוכל(?:ת)?) (?:ארקני(?:ת)?|קסומ?ם?ה?)/],
 ['Warrior of the Mystic Arts','Monk','Sorcerer',/warrior of the mystic arts/]]
// These names mean one subclass even without the class beside them.
const standalone=/^(?:hexblade|divine soul|gloom stalker|battle smith|armorer|artillerist|fey wanderer|horizon walker|monster slayer|swarmkeeper|oathbreaker|clockwork|aberrant|draconic|fathomless)$/

/**
 * Highest spell level a class entry can prepare. Each class counts on its own level, as the multiclass rules say.
 * Warlocks get Pact Magic up to 5th level, then one Mystic Arcanum each of 6th to 9th from level 11.
 */
export function slotLevel({class:name,level,third=false}){
 if(!level)return third?4:half.includes(name)?5:9
 if(third)return level<3?0:Math.min(4,Math.floor((level-1)/6)+1)
 return half.includes(name)?Math.min(5,Math.ceil(level/4)):Math.min(9,Math.ceil(level/2))
}

const others=/\b(?:our|their|his|her|your|enem(?:y|ies)|evil|hostile|opposing|rival|villain\w*|against|fighting|fight|facing|versus|vs|another|other|some|friends?|friend's|ally|allies|teammate|party's|this|that|those|these|every|attacked by|not an?|with an?|like|stop|kill|beat|defeat|scare|trick|fool|charm|attack|escape|escape from|protect|heal|help|save|buff)\b[^,]{0,34}$/
const selves=/(?:\bi am|\bi'm|\bim|\bi play|\bplaying|\bas|\bbeing|\bcharacter(?: is)?|\bmy|\bpc|\bfor|\bcan|\bdoes|\bshould|\bcould|\binto|\bam|^)\s*(?:an?\s+|my\s+)?(?:(?!(?:the|an?)\s)[\w'-]+\s+){0,4}$/
function mine(before,after,named){
 if(/^(?:'s|s)?\s+(?:friend|ally|buddy|teammate|companion|party member|npc|enemy|boss|player|keeps|attacks|is attacking)\b/.test(after))return false
 // "The Warlock spells" asks for a class list.
 if(/^\s+(?:spells?|cantrips?|rituals?|spell list)\b/.test(after)&&!/\b(?:enemy|evil|their|his|her|our|against)\b[^,]{0,20}$/.test(before))return true
 const foe=before.match(others),own=before.match(selves)
 // The closest marker wins: "I'm a wizard fighting an evil cleric" is a wizard.
 if(foe&&(!own||foe.index>=own.index||/\b(?:fighting|against|evil|enemy|our|their)\b/.test(own[0])))return false
 if(own)return true
 return named||!/\b(?:the|an?)\s+(?:[\w'-]+\s+){0,3}$/.test(before)
}
function mineHebrew(before,prefix,after){
 if(/^\s+שלי(?![א-ת])/.test(after))return true
 if(/(?<![א-ת])כמו\s*$/.test(before))return false
 if(/^\s+(?:שלנו|שלהם|שלו|שלה|האויבת?|אויבת?|רשעה?|של ה)/.test(after))return false
 if(/(?:אויב|נגד|מול|יריב|חבר(?:ה|י|תי)?(?:\s+שלי)?)[^,.]{0,14}$/.test(before))return false
 return !prefix.includes('ה')||/אני[^,.]{0,12}$/.test(before)
}
const inRange=n=>n>=1&&n<=20?n:undefined
const spellAfter='(?!\\s*(?:st|nd|rd|th|d\\d|feet|ft|or|spells?|slots?|cantrips?))'

/** Class entries for the player, never for allies or enemies: [{class, level?, third?, list?, subclass?}] */
export function readCharacters(question,spells=/** @type {any[]} */([])){
 const text=plain(question)
 const found=[]
 const clauses=text.split(/[.!?;\n]+|,(?=\s*(?:our|their|the|my|and|but|i|i'm)\b)|\b(?:and|but|while|because|so)\b(?=\s+(?:i|i'm|our|the|my|their)\b)/)
 for(const clause of clauses){
   const spans=[]
   for(const [name,klass,source,pattern] of thirds){
     const m=clause.match(pattern)
     if(m)spans.push({name:klass,at:m.index,end:m.index+m[0].length,third:true,list:source,subclass:klass+' · '+name,he:/[א-ת]/.test(m[0]),prefix:''})
   }
   for(const [name,english,hebrew] of classWords){
     for(const m of clause.matchAll(new RegExp('\\b(?:'+english+')\\b','g')))spans.push({name,at:m.index,end:m.index+m[0].length,prefix:''})
     if(hebrew)for(const m of clause.matchAll(new RegExp('(?<![א-ת])([והלבכמש]{0,2}?)(?:'+hebrew+')(?![א-ת])','g')))
       spans.push({name,at:m.index,end:m.index+m[0].length,prefix:m[1],he:true})
   }
   spans.sort((a,b)=>a.at-b.at||b.end-a.end)
   const kept=spans.filter((s,i)=>!spans.some((o,j)=>j!==i&&o.at<=s.at&&o.end>=s.end&&(o.end-o.at>s.end-s.at)))
   kept.forEach((s,i)=>{
     const before=clause.slice(i?kept[i-1].end:0,s.at),after=clause.slice(s.end,kept[i+1]?.at)
     const lead=before.match(/(?:\b(?:level|lvl|lv)\.?[ -]*(\d{1,2})|\b(\d{1,2})(?:st|nd|rd|th)?[ -]levels?(?: (?:of|in))?|(?:^|[/,+&]|\band)\s*(\d{1,2}))(?:[\s-]+(?!spells?\b|slots?\b|cantrips?\b)[a-z'-]+){0,3}[\s-]*$/)||
       before.match(/(?:רמה|דרגה)\s*(\d{1,2})\s*$/)
     const tail=after.match(new RegExp('^\\s*,?\\s*\\(?\\s*(?:(?:of|at)\\s+)?(?:level|lvl|lv)?\\.?\\s*(\\d{1,2})\\b'+spellAfter))||
       after.match(/^[^\d,./]{0,14}(?:רמה|דרגה|שלב)\s*(\d{1,2})/)||(s.he?after.match(/^\s*(\d{1,2})(?!\d)/):null)
     const level=inRange(Number(tail?.[1]||lead?.slice(1).find(Boolean)))
     if(warcraft.includes(s.name)&&!level)return
     // A class following another of the player's classes belongs to the same character: "Fighter 3 / Wizard 2".
     const joined=i>0&&/^[\s\d/,+&()-]*(?:(?:and|with|plus|levels?|of|an?|dip)[\s\d]*)*$/.test(before)&&kept[i-1].own
     s.own=joined||(s.he?mineHebrew(clause.slice(0,s.at),s.prefix,after):mine(clause.slice(0,s.at),clause.slice(s.end),!!level))
     const same=found.find(c=>c.class===s.name)
     // "Arcane Trickster Rogue 8" names one class twice.
     if(s.own&&same&&!same.level)same.level=level
     if(!s.own||same)return
     found.push({class:s.name,level,...(s.third&&{third:true,list:s.list,subclass:s.subclass}),total:!!lead&&!tail})
   })
 }
 // "Level 5 sorcerer/warlock" gives a total. Neither class can be above total minus one.
 if(found.length>1&&found[0].level>1&&found[0].total&&found.slice(1).every(c=>!c.level)){
   const most=found[0].level-1
   for(const c of found){c.level=most;c.upTo=true}
 }
 const general=generalLevel(text)
 if(found.length===1&&!found[0].level)found[0].level=general
 for(const c of found)delete c.total
 addSubclasses(found,text,spells,general)
 return {characters:found,level:general}
}
function generalLevel(text){
 const rest=text.replace(/\b(?<!level{1,2}ed )(?:above|below|under|over|up to|than|cast|spells?(?: of)?|slots?(?: of)?)\s+(?:a |an |my )?(?:level |lvl )?\d(?:st|nd|rd|th)?(?:[ -]level)?/g,' ')
   .replace(/\b(?:level|lvl)[ -]*\d(?= (?:spells?|slots?))|\b\d(?:st|nd|rd|th)[ -]level(?= (?:spells?|slots?))|לחש\S*[^,.]{0,6}(?:רמה|דרגה)\s*\d|עד (?:רמה|דרגה)\s*\d/g,' ')
 const m=rest.match(/\b(?:i am|i'm|im|at|as|now|character is)\s+(?:a |an )?(?:level|lvl|lv)\.?[ -]*(\d{1,2})\b|\blevell?ed(?: up)?(?: to)? (?:level )?(\d{1,2})\b|\b(?:i am|i'm|at) (\d{1,2})(?:st|nd|rd|th)[ -]level\b|^\s*(?:level|lvl)\.?[ -]*(\d{1,2})\b|[,;(–—-]\s*(?:now |currently )?(?:level|lvl|lv)\.?[ -]*(\d{1,2})\b(?!\s*(?:spells?|slots?|cantrips?))|(?:אני|אנחנו) ב?(?:רמה|דרגה)\s*(\d{1,2})|,\s*(?:רמה|דרגה)\s*(\d{1,2})/)
 return m?inRange(Number(m.slice(1).find(Boolean))):undefined
}
const shortName=name=>clean(name).replace(/^(?:circle|college|oath|path|way|warrior|school)s? of (?:the )?|^the /,'').replace(/ (?:domain|patron|sorcery)$/,'')
function addSubclasses(found,text,spells,level){
 const words=' '+clean(text)+' '
 for(const entry of new Set(spells.flatMap(s=>s.subclasses||[]))){
   const [klass,name]=entry.split(' · ')
   const own=found.find(c=>c.class===klass),short=shortName(name),noun=klass.toLowerCase()
   if(own?.subclass)continue
   const beside=[clean(name),short+' '+noun,noun+' '+short].some(t=>words.includes(' '+t+' '))
   if(own&&beside)own.subclass=entry
   else if(!found.length&&standalone.test(short)&&words.includes(' '+short+' ')){
     const at=text.match(/\b(?:level|lvl|lv)\.?[ -]*(\d{1,2})\b(?!\s*(?:spells?|slots?))/)
     if(!others.test(words.slice(0,words.indexOf(' '+short+' '))))found.push({class:klass,level:level||inRange(Number(at?.[1])),subclass:entry})
   }
 }
}
/** Can this class entry prepare the spell? */
const canCast=(s,c)=>s.level<=slotLevel(c)&&(s.classes.includes(c.list||c.class)||!!c.subclass&&!!s.subclasses?.includes(c.subclass))
/** Entries that have spells at all. A plain Fighter or Rogue adds none. */
const casting=characters=>characters.filter(c=>c.third||c.subclass||!martial.includes(c.class))

/* ---------- Limits ---------- */
const typeWords={Acid:'acid|חומצה',Bludgeoning:'bludgeoning',Cold:'cold|frost|ice|קור|קרח',Fire:'fire|flames?|אש',Force:'force',Lightning:'lightning|electricity|ברק|חשמל',Necrotic:'necrotic|נקרוטי',
 Piercing:'piercing',Poison:'poison|רעל',Psychic:'psychic|נפשי',Radiant:'radiant|קורן',Slashing:'slashing',Thunder:'thunder|רעם'}
const conditionWords={Charmed:'charm(?:ed|s|ing)?|enchant(?:ment|ed)',Frightened:'fear|frighten(?:ed|ing)|scared|fright',Paralyzed:'paraly[sz](?:ed|is|ing)',Stunned:'stun(?:ned|ning|s)?',Blinded:'blind(?:ed|ness|ing)?',Prone:'(?:being )?(?:knocked )?prone',Unconscious:'sleep(?:ing)?|put to sleep'}
const conditionHebrew={Charmed:'קסם|הקסמה',Frightened:'פחד',Paralyzed:'שיתוק',Stunned:'הימום',Blinded:'עיוורון',Prone:'הפלה',Unconscious:'שינה'}
const schoolPattern=/\b(abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation)s?\b/g
const title=word=>word[0].toUpperCase()+word.slice(1)
const wordNumbers={first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,eighth:8,ninth:9}
const booming=/boom|kaboom|blow .{0,30}up|blow up|explos|explode|detonat|nuke|big blast|פיצוץ|בום|לפוצץ/
// An explosion has to damage an area. Which spells feel most explosive is left to ranking and the AI.
function isBlast(s){
 if(!s.damage)return false
 const effect=(s.summary||s.description||'').toLowerCase()
 return /sphere|cube|radius|emanation|cone|cylinder/.test((s.areaOfEffect||'').toLowerCase()+' '+effect)
}
const groupsByBook={Eberron:['ERLW','EFA'],'Forgotten Realms':['FRHoF','SCAG','AitFR-AVT']}

/** One test and one label per kind of limit. The AI can only add limits from this list. */
const kinds={
 maxSpellLevel:[(s,v)=>s.level<=v,()=>''],
 spellLevel:[(s,v)=>s.level===v,v=>v?'Spell level '+v:'Cantrips'],
 noConcentration:[s=>!s.concentration,()=>'No concentration'],
 noDamage:[s=>!s.damage,()=>'No damage'],
 // A spell that lets the caster pick another type, such as Chromatic Orb, still works. Meteor Swarm always burns.
 avoidDamage:[(s,v)=>!list(s.damage?.type).includes(v)||list(s.damage.type).length>1&&/\b(?:choose|choice|chosen)\b[^.]*\b(?:acid|cold|fire|lightning|poison|thunder|radiant|necrotic|type)|\b(?:acid|cold|fire|lightning|poison|thunder|radiant|necrotic)(?: damage)?,? or \w+/i.test(s.description||s.summary||''),v=>'No '+v.toLowerCase()],
 dealsDamage:[(s,v)=>list(s.damage?.type).includes(v)||new RegExp('(?:deal|take|suffer)s? [^.!?]{0,22}'+v+' damage','i').test(s.summary||''),v=>v.toLowerCase()+' damage'],
 blast:[isBlast,()=>'Area damage'],
 castingTime:[(s,v)=>s.castingTime===v,v=>v],
 avoidTime:[(s,v)=>s.castingTime!==v,v=>'No '+v.toLowerCase()],
 school:[(s,v)=>s.school===v,v=>v],
 avoidSchool:[(s,v)=>s.school!==v,v=>'No '+v.toLowerCase()],
 ritual:[s=>!!s.ritual,()=>'Ritual'],
 noVerbal:[s=>s.components?.verbal===false,()=>'No verbal component'],
 noSomatic:[s=>s.components?.somatic===false,()=>'No somatic component'],
 noCost:[s=>!s.components?.cost,()=>'No costly components'],
 noSave:[s=>!s.savingThrow?.length,()=>'No saving throw'],
 avoidCondition:[(s,v)=>!s.conditions?.includes(v),v=>'No '+v.toLowerCase()+' effects'],
 book:[(s,v)=>(groupsByBook[v]||[v]).some(b=>s.source===b||Object.hasOwn(s.alsoIn||{},b)),v=>sources[v]||v]
}
export const limitTypes=['maxSpellLevel','spellLevel','noConcentration','noDamage','avoidDamage','castingTime','avoidTime','school','avoidSchool','ritual','noVerbal','noSomatic','noCost','noSave']
export const satisfies=(s,limits)=>limits.every(l=>kinds[l.type][0](s,l.value))
export const limitLabels=limits=>[...new Set(limits.map(l=>kinds[l.type][1](l.value)).filter(Boolean))]

/** The library's own filters for a request. Limits without a matching filter are left to the list of picks. */
export function tableFilters({people,cap,limits}){
 const out={},add=(key,...rows)=>{out[key]=[...new Set([...(out[key]||[]),...rows])]}
 if(people.length)add('Class',...people.map(c=>c.list||c.class))
 const exact=limits.find(l=>l.type==='spellLevel')?.value,name=n=>n?String(n):'Cantrip'
 if(exact!==undefined)add('Level',name(exact))
 else if(cap<9)add('Level',...Array.from({length:cap+1},(_,n)=>name(n)))
 for(const {type,value} of limits){
   if(type==='noConcentration')add('Concentration','No')
   if(type==='castingTime')add('Casting time',value)
   if(type==='avoidTime')add('Casting time',...['Action','Bonus Action','Reaction','Longer'].filter(t=>t!==value))
   if(type==='school')add('School',value)
   if(type==='avoidSchool')add('not.School',value)
   if(type==='noSave')add('Saving throw','No saving throw')
   if(type==='noDamage')add('Damage type','No damage')
   if(type==='dealsDamage')add('Damage type',value)
   if(type==='ritual')add('Ritual','Yes')
   if(type==='noVerbal')add('Verbal','Not required')
   if(type==='noSomatic')add('Somatic','Not required')
   if(type==='noCost')add('Material cost','Free')
   if(type==='book')add('Sourcebook',...(groupsByBook[value]||[value]).map(b=>sources[b]||b))
 }
 return out
}

/** Limits the player states in words. Themes and goals never become limits. */
export function readLimits(question){
 const q=plain(question),limits=[]
 const add=(type,value=/** @type {any} */(true))=>{if(!limits.some(l=>l.type===type&&l.value===value))limits.push({type,value})}
 const no='(?:no|not|without(?: using| any| the)?|nothing (?:with|that (?:uses|deals|involves))|avoid(?:ing)?|non)'
 // Spell level. "Up to" and "only have 2nd-level slots" are ceilings, "a 3rd level spell" is exact.
 const ordinal='(?:(?:spell[- ]?)?(?:level|lvl)[ -]*(\\d)|(\\d)(?:st|nd|rd|th)(?:[ -]level)?|('+Object.keys(wordNumbers).join('|')+')[ -]level)'
 const value=m=>m&&(wordNumbers[m[3]]??Number(m[1]||m[2]))
 const under=value(q.match(new RegExp('\\b(?:below|under|less than|lower than|cheaper than)\\s+(?:a |an )?'+ordinal)))
 const top=value(q.match(new RegExp('\\b(?:up to|at most|nothing (?:above|over|higher than)|no(?:t)? (?:higher|more) than|max(?:imum)?(?: of)?|only (?:have|got)(?: an?| my)?(?: \\w+)?)\\s+(?:a |an )?'+ordinal)))??
   Number(q.match(/עד (?:ל?לחש\S* )?(?:מ|ב)?(?:רמה|דרגה)\s*(\d)/)?.[1]??NaN)
 if(under)add('maxSpellLevel',under-1)
 else if(top>=0)add('maxSpellLevel',top)
 else if(/\bcantrips?\b|קנטריפ/.test(q)&&!/\b(?:not|no|besides|except|than) (?:an? )?cantrips?\b/.test(q))add('spellLevel',0)
 else{
   const exact=q.match(/\bspell[- ]level\s*(\d)|\b(?:level|lvl)[ -]*(\d)(?= spells?\b)|\b(\d)(?:st|nd|rd|th)[ -]level(?= (?:\w+ )?spells?\b)|לחש\S*\s+(?:מ|ב)?(?:רמה|דרגה)\s*(\d)/)
   if(exact)add('spellLevel',Number(exact.slice(1).find(Boolean)))
 }
 if(/(?:without|no|non|avoid|don't want|nothing (?:with|that (?:needs|requires|uses))|בלי|ללא)[ -]*(?:requiring |needing |using |any )?(?:concentration|concentrating|ריכוז)|already concentrating|i'm concentrating on|(?:לא (?:צריך|דורש|דורשים)|כבר מ?) ?(?:ריכוז|תרכז|רוכז)/.test(q))add('noConcentration')
 const harmless=/\b(?:no damage|harmless(?:ly)?|without (?:doing |dealing |causing )?(?:any )?damage|(?:without|not) (?:actually |really )?(?:hurting|harming|injuring)|(?:hurts?|harms?) (?:nobody|no one|no-one))\b|בלי (?:לפגוע|נזק|לגרום נזק|להזיק)/.test(q)
 if(harmless)add('noDamage')
 for(const [type,words] of Object.entries(typeWords)){
   if(new RegExp('\\b'+no+' (?:deal |use |using |be )?(?:'+words+')\\b(?!\\s*(?:resist|immun))|\\b(?:immune|resistant|immunity|resistance|resists)(?: to)? (?:\\w+ and )?(?:'+words+')\\b|\\b(?:'+words+')(?: damage| spells?)? (?:(?:is|are) (?:useless|pointless|no good|ineffective)|(?:does|do)(?:n\'t| not) work)\\b|(?:בלי|ללא|חסינ?ה? ל|חסין ל|עמיד ל)\\s*(?:'+words+')(?![א-ת])').test(q)&&
     !/\b(?:make|give|grant|become|be|gain|get|need|want)\b.{0,20}\b(?:immune|resistan)/.test(q))add('avoidDamage',type)
 }
 const wanted=q.match(/\b(fire|cold|lightning|thunder|necrotic|radiant|psychic|force|acid|poison|bludgeoning|slashing|piercing) damage\b/)?.[1]
 if(wanted&&!/\b(?:no|avoid|prevent|resist\w*|reduce|protect\w*|immune|without|absorb\w*|against|not)\b.{0,25}damage/.test(q))add('dealsDamage',title(wanted))
 for(const [name,words] of Object.entries(conditionWords))
   if(new RegExp('\\b(?:immune|immunity|resistant) to (?:being )?(?:\\w+ (?:and|or) )?(?:'+words+')\\b|\\bcan(?:\'t|not) be (?:'+words+')\\b|(?:חסינ?ה?|חסינים) ל(?:'+conditionHebrew[name]+')').test(q)&&
     !/\b(?:make|give|grant|become|be|gain|get|need|want)\b.{0,20}\bimmune|\b(?:we|i|my \w+|our \w+) can(?:'t|not) be\b/.test(q))add('avoidCondition',name)
 // Timing they ruled out or already spent, then timing they asked for.
 const spent=t=>new RegExp('\\b(?:no|without|avoid|save|keep|used|spent|spend|using)\\s+(?:up )?(?:a |my |the |any )?'+t+'\\b|\\b'+t+' (?:is |was )?(?:already )?(?:used|spent|gone|taken)\\b').test(q)&&!new RegExp('\\busing (?:a |my )'+t).test(q)
 const bonusHe=/(?:השתמשתי|ניצלתי|בלי|ללא|אין לי)[^,.]{0,8}פעולת ה?בונוס/.test(q)
 if(spent('bonus action')||bonusHe)add('avoidTime','Bonus Action')
 else if(/\b(?:as|with|using|use|only) (?:a |my |just (?:a |my ))?bonus action\b|\bbonus[- ]action (?:\w+ )?(?:spells?|teleport|heal\w*|escape|attack|cantrips?)\b|כפעולת בונוס|בפעולת בונוס/.test(q))add('castingTime','Bonus Action')
 if(spent('reaction'))add('avoidTime','Reaction')
 else if(/\b(?:as|with|using|use) (?:a |my )reaction\b|\breaction (?:spells?|cantrips?)\b/.test(q))add('castingTime','Reaction')
 for(const m of q.matchAll(schoolPattern)){
   const name=title(m[1]),before=q.slice(0,m.index),after=q.slice(m.index+m[0].length)
   if(/\b(?:not?|without|avoid|except|besides)\b(?:\s+(?:an?|any))?(?:\s+\w+\s+(?:or|and|nor))?\s*$/.test(before))add('avoidSchool',name)
   else if(/^ (?:spells?|cantrips?|rituals?|school)\b/.test(after)||/\b(?:only|school of)\s*$/.test(before)||clean(q)===m[1])add('school',name)
 }
 if(/\brituals?\b/.test(q)&&!/(?:no|without|non)[ -]ritual/.test(q)||/לחש\S* (?:טקס|ריטואל)/.test(q))add('ritual')
 if(/\b(?:no|without|avoid) (?:a |any )?(?:verbal|speaking|talking|words)|\b(?:i |we )?(?:can't|cannot|can not|am unable to) (?:speak|talk)\b|\b(?:i'm|i am|we're) (?:gagged|silenced|mute)|(?:לא (?:יכולה?|מסוגלת?) לדבר|בלי (?:לדבר|מילים))/.test(q))add('noVerbal')
 if(/\b(?:no|without|avoid) (?:a |any )?somatic|\bmy hands are (?:tied|bound|full|cuffed)|\bhands (?:tied|bound)|הידיים שלי (?:קשורות|תפוסות)|בלי תנועות/.test(q))add('noSomatic')
 if(/\b(?:no|not need|without|avoid|can't afford|cannot afford)\b[^.!?]{0,14}\b(?:costly|expensive|pricey|cost(?:ing)?|diamonds?|gold|money|valuable)\b[^.!?]{0,14}|\b(?:broke|have no (?:money|gold|diamonds))\b|(?:בלי|אין (?:לי|לנו)) (?:כסף|יהלומים|זהב|רכיבים יקרים)/.test(q))add('noCost')
 if(/\b(?:without|no) (?:a |any )?(?:sav(?:e|es|ing throws?))\b|בלי (?:גלגול )?הצלה/.test(q))add('noSave')
 if(booming.test(q)&&!/\bboom(?:ing|erang)\b/.test(q)&&!harmless&&!/no damage|without (?:doing )?(?:damage|hurt|harm)|just (?:a )?(?:noise|sound)|distract|loud noise|רעש בלבד/.test(q)&&
   !/\b(protect|survive|stop|avoid|resist|against|sound|noise|illusion|escape|cancel|prevent|counter|fake|silent|booming blade)\b/.test(q))add('blast')
 const {code}=sourceQuery(question)
 if(code)add('book',code)
 return limits
}

/* A limit proposed by the AI counts only when the player's own words, quoted back, mention its subject. */
const subjects={
 maxSpellLevel:/\d|first|second|third|fourth|fifth|cantrip|slot|קנטריפ/,spellLevel:/\d|first|second|third|fourth|fifth|cantrip|קנטריפ/,
 noConcentration:/concentrat|focus|ריכוז|מתרכז|מרוכז/,noDamage:/hurt|harm|damage|kill|injur|wound|bloodshed|violen|nonlethal|non-lethal|peaceful|לפגוע|נזק|להרוג|לפצוע/,
 avoidDamage:/./,castingTime:/action|בונוס|תגובה/,avoidTime:/action|בונוס|תגובה/,school:/./,avoidSchool:/./,ritual:/ritual|טקס|ריטואל/,
 noVerbal:/speak|talk|voice|silen|quiet|gag|mute|verbal|words|לדבר|מילים|בשקט|קול/,noSomatic:/hand|arms|tied|bound|shackle|somatic|gestur|ידיים|קשור/,
 noCost:/cost|expens|money|gold|diamond|afford|broke|poor|material|component|כסף|זהב|יקר|יהלומ|רכיב/,noSave:/sav(?:e|ing)|הצלה/
}
const values={maxSpellLevel:v=>/^\d$/.test(v)?Number(v):undefined,spellLevel:v=>/^\d$/.test(v)?Number(v):undefined,avoidDamage:v=>damageTypes.find(t=>t===title(v)),
 castingTime:v=>castingTimes.find(t=>t.toLowerCase()===v),avoidTime:v=>castingTimes.find(t=>t.toLowerCase()===v),school:v=>schools.find(t=>t===title(v)),avoidSchool:v=>schools.find(t=>t===title(v))}
const squash=text=>plain(String(text)).replace(/\s+/g,' ').trim()
export function acceptLimits(proposed,question,known=/** @type {any[]} */([])){
 const said=squash(question),out=[]
 for(const row of Array.isArray(proposed)?proposed.slice(0,8):[]){
   if(!row||!limitTypes.includes(row.type)||typeof row.quote!=='string')continue
   const quote=squash(row.quote),raw=String(row.value||'').toLowerCase().trim()
   const value=values[row.type]?(raw?values[row.type](raw):undefined):true
   if(value===undefined||quote.length<3||!said.includes(quote)||!subjects[row.type].test(quote))continue
   if(row.type==='avoidDamage'&&!new RegExp(typeWords[value]).test(quote))continue
   if(/school/i.test(row.type)&&!quote.includes(String(value).toLowerCase().slice(0,6)))continue
   // A character level is not a spell level.
   if(/SpellLevel|spellLevel/.test(row.type)&&(!/spell|slot|cantrip|לחש|קנטריפ/.test(quote)||known.some(l=>/pellLevel/.test(l.type))))continue
   if(!known.some(l=>l.type===row.type&&l.value===value))out.push({type:row.type,value})
 }
 return out
}

/* ---------- Who may cast what ---------- */
/**
 * The rules for one question: form settings, the character and stated limits. Returns the spells that satisfy
 * all of them and labels that show the player what was applied.
 */
export function readRequest(spells,question,{caster='',max=9,exclude=/** @type {string[]} */([]),focus=false,memory}=/** @type {{caster?:string,max?:number,exclude?:string[],focus?:boolean,memory?:any}} */({})){
 const read=memory||readCharacters(question,spells)
 let people=casting(read.characters)
 if(caster){
   const match=people.find(c=>c.class===caster)
   people=[match||{class:caster,level:read.characters.length?undefined:read.level}]
 }
 const limits=memory?[...memory.limits]:readLimits(question)
 if(focus&&!limits.some(l=>l.type==='noConcentration'))limits.push({type:'noConcentration',value:true})
 const asked=limits.find(l=>l.type==='maxSpellLevel')?.value??9
 // "Pact slots" excludes Mystic Arcanum, which doesn't use slots.
 const pactOnly=/\bpact (?:magic|slots?)\b/.test(plain(question))
 const reach=people.length?Math.max(...people.map(c=>c.class==='Warlock'&&pactOnly?Math.min(5,slotLevel(c)):slotLevel(c))):read.level&&!read.characters.length?slotLevel({level:read.level}):9
 const cap=Math.min(max,asked,reach)
 const eligible=spells.filter(s=>s.level<=cap&&!exclude.includes(s.id)&&(!people.length||people.some(c=>canCast(s,c)))&&satisfies(s,limits))
 const arcanum=people.find(c=>c.class==='Warlock'&&c.level>=11&&cap>5)
 const who=people.map(c=>(c.subclass?.split(' · ')[1]||c.class)+(c.level?(c.upTo?' up to ':' ')+c.level:'')).join(' / ')
 return {eligible,limits,people,cap,who,caster:people.length===1?people[0].list||people[0].class:'',
   labels:[who||'All classes','≤ '+cap,arcanum?'Levels 6+ are Mystic Arcanum, once per long rest':'',...limitLabels(limits)].filter(Boolean)}
}

/* ---------- Sourcebooks ---------- */
const titles=Object.entries(sources).flatMap(([code,name])=>
 [name,...(code.length>=3&&code!=='WoW'?[code]:[])].map(t=>[clean(t),code]))
titles.push(['world of warcraft','WoW'],['warcraft','WoW'],['tashas','TCE'],['xanathars','XGE'],['fizbans','FTD'],['strixhaven','SCC'])
for(const group of Object.keys(groupsByBook))titles.push([clean(group),group])
titles.sort(([a],[b])=>b.length-a.length)
/** The book a question names, and what is left of the question without it. */
export function sourceQuery(question){
 const text=' '+clean(question)+' '
 const match=titles.find(([name])=>text.includes(' '+name+' '))||
   (/\bWoW\b/.test(question)||/\b(?:from|in|the) wow\b|\bwow (?:book|spells)\b/.test(text)?['wow','WoW']:null)
 if(!match||/\b(?:tashas|fizbans) (?!book\b|spells?\b|cauldron of everything|treasury of dragons)\w/.test(text)&&!text.includes(' from '))return {}
 return {code:match[1],rest:text.replace(' '+match[0]+' ',' ')}
}

/* ---------- Language ---------- */
const scripts=[['Hebrew',/[\u05d0-\u05ea]/g],['Arabic',/[\u0600-\u06ff]/g],['Russian',/[\u0400-\u04ff]/g],['Greek',/[\u0370-\u03ff]/g],['Japanese',/[\u3040-\u30ff]/g],['Korean',/[\uac00-\ud7af]/g],['Chinese',/[\u4e00-\u9fff]/g]]
const common={
 English:'the a an i im my me you your is are was it its this that what which how do does can to of in on for with without and or but not something someone want need give make spell spells help who when',
 Spanish:'el la los las un una de que y en con sin por para mi yo soy quiero necesito hechizo hechizos puedo como cómo es este esta del al',
 French:'le la les un une des de du je suis mon ma et est pour avec sans que qui dans sort sorts veux peux comment ce cette',
 German:'der die das ein eine ich bin mein und ist mit ohne für zauber will kann wie nicht einen den dem zu',
 Portuguese:'o os as um uma eu sou meu minha e é com sem para que quero preciso magia feitiço como não do da em',
 Italian:'il lo la gli un una io sono mio mia e è con senza per che voglio incantesimo come di del della non'
}
export const languages=[...scripts.map(s=>s[0]),...Object.keys(common)]
const names={hebrew:'Hebrew','עברית':'Hebrew',english:'English','אנגלית':'English',spanish:'Spanish',french:'French',german:'German',russian:'Russian',arabic:'Arabic',portuguese:'Portuguese',italian:'Italian'}
/** Language a text is written in, or '' when a few words give no evidence. */
export function writtenIn(text){
 const [script,count]=scripts.map(([name,re])=>/** @type {[string,number]} */([name,(text.match(re)||[]).length])).sort((a,b)=>b[1]-a[1])[0]
 const latin=(text.match(/[a-zà-ÿ]/gi)||[]).length
 // English spell names inside Hebrew text don't make it English.
 if(count&&count*3>=latin)return script
 const words=plain(text).match(/[a-zà-ÿ]+/g)||[]
 const [name,hits]=Object.entries(common).map(([n,w])=>/** @type {[string,number]} */([n,words.filter(x=>w.split(' ').includes(x)).length])).sort((a,b)=>b[1]-a[1])[0]
 return hits?name:''
}
/** Language to answer in: the one the player asks for, otherwise the one they write in. */
export function replyLanguage(question,vocabulary=''){
 const asked=plain(question).match(/\b(?:answer|reply|respond|explain|write)(?: \w+){0,3} in (\w+)|(?:תענה|תעני|ענה|עני|תסביר|תסבירי|תשובה)[^.]{0,12}ב(עברית|אנגלית)/)
 const named=names[asked?.[1]||asked?.[2]]
 if(named)return named
 const seen=writtenIn(question)
 if(seen)return seen
 // Short questions such as "fireball" have no common words. Known rules words mean English.
 return clean(question).split(' ').some(w=>w.length>3&&vocabulary.includes(w))?'English':'the language of the question'
}
