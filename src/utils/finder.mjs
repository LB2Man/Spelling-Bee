const classes=['Artificer','Bard','Cleric','Druid','Paladin','Ranger','Sorcerer','Warlock','Wizard']
const hebrew=['ממציא','פייטן','כוהן','דרואיד','פלאדין','סייר','מכשף','וורלוק','אשף']
const effects=[
 [/escape|blink|teleport|לברוח|שיגור/,'teleport'],
 [/shadow|darkness|צללים|חושך/,'darkness invisible shadow'],
 [/freeze|frost|ice\b|קרח|להקפיא/,'cold ice restrained'],
 [/time mage|manipulate time|time magic|controls? time|time wizard|זמן/,'slow haste speed'],
 [/healing|heal\b|ריפוי|לרפא/,'regain heal'],
 [/fire|flame|אש(?!ף)/,'fire flame'],
 [/hide\b|stealth|invisib|להיעלם/,'invisible stealth'],
 [/protect|defen|הגנה/,'shield armor resistance'],
 [/scare|fear|פחד/,'frightened'],
 [/disguise|look like|להתחפש/,'disguise appearance']
]
export function find(spells,question,ai={},max=9,selected='',exclude=[],focus=false){
 const q=question.toLowerCase()
 const caster=selected||classes.find((c,i)=>new RegExp('\\b'+c+'\\b','i').test(q)||q.includes(hebrew[i]))||classes.find(c=>c===ai.caster)
 const level=Number(q.match(/(?:level|lvl|דרגה|רמה)\s*(\d+)/)?.[1]||ai.level)
 const half=['Ranger','Paladin','Artificer'].includes(caster)
 const cap=level>=1&&level<=20&&caster?Math.min(caster==='Warlock'||half?5:9,Math.ceil(level/(half?4:2))):9
 const noFocus=focus||ai.noFocus||/(without|no|non|avoid|בלי|ללא)[ -]*(?:requiring )?(concentration|ריכוז)/.test(q)
 const groups=effects.filter(([re])=>re.test(q)).map(([,words])=>words.split(' '))
 const words=[...new Set([...(ai.terms||[]).map(t=>t.toLowerCase()),...(q.match(/[a-z]{4,}/g)||[]).filter(x=>!('time controls shadow without escape cast would need looking please want something spell spells wizard character level help with that like have without concentration need make this enemy enemies from what would should find please'.split(' ').includes(x)||classes.some(c=>c.toLowerCase()===x)) )])]
 const hits=[]
 for(const s of spells){
   if(s.level>Math.min(max,cap)||caster&&!s.classes.includes(caster)||noFocus&&s.concentration||exclude.includes(s.id))continue
   const name=s.name.toLowerCase()
   const body=[s.summary,s.description,s.damage?.type,s.conditions].join(' ').toLowerCase()
   const summary=(s.summary||'').toLowerCase()
   const weight=t=>name===t?12:name.includes(t)?8:summary.startsWith(t)?7:summary.includes(t)?4:body.includes(t)?1:0
   const score=(q.includes(name)?100:0)+(groups.some(g=>g.includes('teleport'))&&/^(misty step|dimension door|thunder step)$/.test(name)&&!s.modified?20:0)+groups.reduce((n,g)=>n+Math.max(...g.map(weight))*3,0)+words.reduce((n,t)=>n+weight(t),0)
   if(score) hits.push({s,score})
 }
 return {caster,cap:Math.min(max,cap),noFocus,hits:hits.sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.s.id)}
}
