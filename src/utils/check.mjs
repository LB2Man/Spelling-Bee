// Compares a spell's rules text with the fields that filters, comparison and Beeatrice rely on. It only points
// things out, because a DM may word a rule in a way no pattern expects.
const list=v=>Array.isArray(v)?v:v?[v]:[]
const cap=t=>t[0].toUpperCase()+t.slice(1).toLowerCase()
const unique=a=>[...new Set(a)]
const abilities='Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma'
const types='Acid|Bludgeoning|Cold|Fire|Force|Lightning|Necrotic|Piercing|Poison|Psychic|Radiant|Slashing|Thunder'
const conditions='Blinded|Charmed|Deafened|Frightened|Grappled|Incapacitated|Invisible|Paralyzed|Petrified|Poisoned|Prone|Restrained|Stunned|Unconscious'
/** Play guides say "blind it" as often as "it has the Blinded condition". */
const stems={Blinded:'blind',Charmed:'charm',Deafened:'deaf',Frightened:'fright|fear|flee|panic',Grappled:'grappl|grab',Incapacitated:'incapacitat',Invisible:'invisib|unseen',Paralyzed:'paraly',Petrified:'petrif|stone',Poisoned:'poison',Prone:'prone|knock|topple',Restrained:'restrain|entangle|bind|trap',Stunned:'stun',Unconscious:'unconscious|sleep',Exhaustion:'exhaust'}
const all=(text,pattern,flags='gi')=>[...text.matchAll(new RegExp(pattern,flags))]
const dice=text=>unique(all(String(text||''),'\\b\\d*d\\d+\\b').map(m=>m[0].toLowerCase()))
const and=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1)

/** Rolled damage in the text, such as "8d6 Fire damage". */
const rolled=text=>all(text,`(\\d*d\\d+(?:\\s*\\+\\s*\\d+)?) (?:(?:extra|additional) )?(${types})?(?: damage)`).filter(m=>/damage/i.test(m[0]))
/** Saves a target makes. "Advantage on Strength saving throws" is a benefit, not a save against the spell. */
const saves=text=>unique(all(text,`\\b(?:makes?|making|succeeds? on|fails?|repeats?|attempts?|requires?|with|on|against) (?:an? |another |its |their |the )?(?:successful |failed |new |initial )?(${abilities}) sav(?:e|ing throw)\\b(?!s)`).map(m=>cap(m[1])))

/**
 * @param {import('../types').Spell} s
 * @returns {{field:string,text:string,fix?:Partial<import('../types').Spell>}[]}
 */
export function checkSpell(s){
 const found=[],text=s.description||'',more=text+'\n'+(s.higherLevels||'')+'\n'+(s.statBlock||'')
 const say=(field,message,fix)=>found.push({field,text:message,...(fix&&{fix})})
 const has=word=>new RegExp('\\b'+word+'\\b','i').test(more)
 const hits=rolled(text),hitTypes=unique(hits.flatMap(m=>m[2]?[cap(m[2])]:[]))
 const listed=dice(s.damage?.dice),named=list(s.damage?.type)
 const first=hits[0]?.[1].replace(/\s/g,'')

 if(hits.length&&!s.damage)say('Damage','The description deals '+first+' damage, but no damage is filled in.',{damage:{dice:first,type:hitTypes}})
 else{
  if(listed.length&&dice(more).length&&!listed.some(d=>dice(more).includes(d)))
   say('Damage','The damage dice are '+s.damage.dice+', but the description says '+and(dice(text).length?dice(text):dice(more))+'.',hits.length?{damage:{...s.damage,dice:first}}:undefined)
  const wrong=named.filter(t=>!has(t)),missing=hitTypes.filter(t=>!named.includes(t))
  if(wrong.length&&missing.length)say('Damage type','The damage type is '+and(named)+', but the description says '+and(missing)+'.',{damage:{...s.damage,type:hitTypes}})
  else if(missing.length&&s.damage)say('Damage type','The description also deals '+and(missing)+' damage.',{damage:{...s.damage,type:unique([...named,...missing])}})
 }
 const made=saves(text),kept=list(s.savingThrow)
 const absent=made.filter(a=>!kept.includes(a)),extra=kept.filter(a=>!has(a))
 if(absent.length)say('Saving throw','The description asks for '+and(absent)+' saving throws that aren’t filled in.',{savingThrow:unique([...kept.filter(a=>has(a)),...absent])})
 else if(extra.length)say('Saving throw','The saving throw is '+and(extra)+', but the description doesn’t mention it.',{savingThrow:kept.filter(a=>has(a))})

 const inflicted=unique(all(text,`\\b(?:has|have|be|is|are|becomes?|gains?|falls?|knocked|with) (?:the )?(${conditions})\\b(?! (?:creature|target|or willing|or incapacitated))`).map(m=>cap(m[1])))
 const lost=list(s.conditions).filter(c=>!new RegExp('\\b'+(stems[c]||c),'i').test(more))
 if(lost.length)say('Conditions',and(lost)+' is filled in as a condition, but the description doesn’t mention it.',{conditions:list(s.conditions).filter(c=>!lost.includes(c))})
 else if(!list(s.conditions).length&&!list(s.removes).length&&inflicted.length&&(kept.length||made.length))say('Conditions','The description names the '+and(inflicted)+' condition, but none is filled in.',{conditions:inflicted})

 const strange=dice(s.summary).filter(d=>!dice(more).includes(d)&&!listed.includes(d))
 if(strange.length&&dice(more).length)say('Quick summary','The summary says '+and(strange)+', which the description doesn’t.')
 if(text&&s.summary&&s.summary.length>text.length&&text.length>80)say('Quick summary','The summary is longer than the description.')

 if(!s.concentration&&/\bconcentration\b/i.test(s.duration))say('Concentration','The duration mentions concentration, but it isn’t ticked.',{concentration:true,duration:cap(s.duration.replace(/concentration,?\s*(?:up to\s*)?/i,'').trim()||'1 minute')})
 if(s.concentration&&/^instant/i.test(s.duration))say('Concentration','An instantaneous spell can’t need concentration.',{concentration:false})
 if(/^instant/i.test(s.duration)&&/\b(?:for the duration|until the spell ends)\b/i.test(text))say('Duration','The description has a lasting effect, but the duration is '+s.duration+'.')
 if(/^reaction/i.test(s.castingTime)&&!s.trigger)say('Trigger','A reaction needs a trigger, so players know when they can cast it.')

 const c=s.components||{},worth=(c.description||'').match(/worth (?:at least )?([\d,]+)\+? ?(gp|sp|cp)/i)
 if(c.material&&!c.description?.trim())say('Components','Name the material component.')
 if(c.material&&worth){
  const cost=Number(worth[1].replace(/,/g,''))/({gp:1,sp:10,cp:100})[worth[2].toLowerCase()]
  if(!c.cost)say('Components','The material is worth '+worth[1]+' '+worth[2]+', but the cost is empty.',{components:{...c,cost}})
 }
 if(c.material&&!c.consumed&&/\bwhich the spell consumes\b/i.test(c.description||''))say('Components','The material is consumed, but that isn’t ticked.',{components:{...c,consumed:true}})

 if(!s.healing&&/\b(?:regains?|restores?) (?:a number of |up to )?(?:\d*d\d+[^.]{0,40}|\d+ )hit points\b/i.test(text)&&!/can(?:’|')?t regain/i.test(text))say('Healing','The description restores hit points, but Healing isn’t ticked.',{healing:true})
 if(!s.temporaryHP&&/\b(?:gains?|gets?|grants?|has|receives?) (?:[\w+]+ ){0,6}temporary hit points\b/i.test(text))say('Temporary HP','The description grants temporary hit points, but that isn’t ticked.',{temporaryHP:true})
 const area=text.match(/\b(\d+)-foot(?:-radius)?(?: |-)(?:radius|sphere|cone|cube|emanation|line|cylinder)\b[^.]{0,20}/i)
 const size=v=>String(v||'').match(/\d+/g)||[]
 if(s.areaOfEffect&&area&&size(s.areaOfEffect).length&&!size(s.areaOfEffect).some(n=>new RegExp('\\b'+n+'\\b').test(more)))
  say('Area','The area is '+s.areaOfEffect+', but the description says '+area[0].trim().split(/\s+/).slice(0,2).join(' ')+'.')
 if(s.level===0&&/spell slot/i.test(s.higherLevels||''))say('Higher levels','A cantrip doesn’t use spell slots. It improves at character levels 5, 11 and 17.')
 if(!s.classes?.length&&!s.subclasses?.length&&!s.settingClasses?.length)say('Classes','No class can cast this, so class filters and Beeatrice leave it out for most players.')
 return found
}

const yes=v=>v?'Yes':'No'
const parts=c=>[c?.verbal&&'V',c?.somatic&&'S',c?.material&&'M'+(c.description?' ('+c.description+')':'')].filter(Boolean).join(', ')||'None'
/** Every field a DM can change, as words. */
const shown=[
 ['Name',s=>s.name],['Level',s=>s.level?String(s.level):'Cantrip'],['School',s=>s.school],['Classes',s=>list(s.classes).join(', ')],
 ['Casting time',s=>s.castingTime],['Trigger',s=>s.trigger],['Range',s=>s.range],['Duration',s=>s.duration],
 ['Concentration',s=>yes(s.concentration)],['Ritual',s=>yes(s.ritual)],['Components',s=>parts(s.components)],
 ['Material cost',s=>s.components?.cost?s.components.cost+' gp':'None'],['Material consumed',s=>yes(s.components?.consumed)],
 ['Damage',s=>s.damage?.dice],['Damage type',s=>list(s.damage?.type).join(', ')],['Saving throw',s=>list(s.savingThrow).join(', ')],
 ['Attack',s=>list(s.attack).join(', ')],['Area',s=>s.areaOfEffect],['Conditions',s=>list(s.conditions).join(', ')],['Conditions cleared',s=>list(s.removes).join(', ')],
 ['Healing',s=>yes(s.healing)],['Temporary HP',s=>yes(s.temporaryHP)],['Summoning',s=>yes(s.summons)],
 ['Description',s=>s.description],['Quick summary',s=>s.summary],['Higher levels',s=>s.higherLevels],['Creature statistics',s=>s.statBlock],['DM note',s=>s.dmNote],
]
/**
 * @param {import('../types').Spell} a
 * @param {import('../types').Spell} b
 * @returns {{name:string,before:string,after:string}[]}
 */
export function differences(a,b){
 return shown.map(([name,read])=>({name,before:String(read(a)??'').trim()||'None',after:String(read(b)??'').trim()||'None'})).filter(r=>r.before!==r.after)
}
/** A copy to build on. It is its own spell, so nothing links it to the book the original came from. */
export function duplicate(s,id){
 const {name,level,school,castingTime,range,duration,components,concentration,ritual,classes,summary,description,damage,savingThrow,areaOfEffect,conditions,removes,attack,healing,temporaryHP,trigger,statBlock,summons,higherLevels,scalable}=s
 const copy={id,name:name.slice(0,90)+' (copy)',level,school,castingTime,range,duration,components:{...components},concentration,ritual,classes:[...classes],summary,description,damage,savingThrow,areaOfEffect,conditions,removes,attack,healing,temporaryHP,trigger,statBlock,summons,higherLevels,scalable,content:'Homebrew',source:'Homebrew',edition:'Other',aliases:[]}
 return JSON.parse(JSON.stringify(copy))
}
