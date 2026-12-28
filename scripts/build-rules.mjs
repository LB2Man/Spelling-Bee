// Builds src/data/rules.json from the two System Reference Documents. Only needed when Wizards of the Coast
// publishes a correction. The text is copied, never rewritten, so every quote on the site can be checked against
// the page it names. Both documents are licensed under CC BY 4.0, see public/credits.txt.
//   node scripts/build-rules.mjs SRD_CC_v5.2.1.pdf SRD_CC_v5.1.pdf   (needs pdftohtml from Poppler)
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

const documents=[
 {edition:'2024',file:process.argv[2],color:'#88191f',ranges:[[5,18],[104,106],[176,191],[120,120],[124,124],[161,162]]},
 {edition:'2014',file:process.argv[3],color:'#943634',ranges:[[76,103],[358,359],[131,131],[137,138],[179,179]]},
]
if(!process.argv[3])throw Error('Give the paths of SRD 5.2.1 and SRD 5.1.')
// Spells that rules questions are often about. Nothing else is taken from the pages with spell descriptions.
const spells=new Set(['Counterspell','Dispel Magic','Shield','Silence']),spellPage=(edition,page)=>edition==='2024'?page>106&&page<176:page>103&&page<358
// Headings the 2014 document prints in black, inside a box.
const boxed=new Set(['Casting in Armor','The Schools of Magic','Exhaustion','Hiding','Combat Step by Step'])
// Rules that never touch a spell question, and lists that only make sense as a table.
const skip=/^(?:Glossary Conventions|Rules Definitions|Adventure|Alignment|Campaign|Challenge Rating|Character Sheet|Encounter|Friendly|Hostile|Indifferent|Attitude|Monster|Nonplayer Character|Player Character|Stat Block|Per Day|Carrying Capacity|Carrying Capacity by .*|Lifting and Carrying|Object Hit Points|Object Armor Class|Rhythm of Play|The Six Abilities|Ability Descriptions|Travel.*|Variant.*|Lifestyle.*|Crafting|Practicing.*|Recuperating|Researching|Training|Food.*|Water|Dehydration.*|Malnutrition.*|Marching Order|Vehicles|Between Adventures|Downtime Activities|Position on the Grid|Squares|Map.*|.*continued\)?)$/i

const decode=t=>t.replace(/<\/?[bi]>/g,'').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&amp;/g,'&')
 .replace(/-?\u00ad?[\u2010\u2011]+/g,'-').replace(/[\t\u00a0 ]+/g,' ')

function lines({edition,file,color,ranges}){
 const dir=mkdtempSync(path.join(tmpdir(),'rules-')),out=[]
 for(const [from,to] of ranges){
  const name=path.join(dir,'r'+from)
  execFileSync('pdftohtml',['-xml','-i','-f',from,'-l',to,file,name],{stdio:'ignore'})
  const xml=readFileSync(name+'.xml','utf8'),fonts={}
  for(const page of xml.split('<page ').slice(1)){
   const number=Number(page.match(/number="(\d+)"/)[1]),width=Number(page.match(/width="(\d+)"/)[1]),height=Number(page.match(/height="(\d+)"/)[1])
   for(const [,id,size,family,c] of page.matchAll(/<fontspec id="(\d+)" size="(\d+)" family="([^"]+)" color="([^"]+)"/g))fonts[id]={size:Number(size),heading:c===color&&/SemiBold/.test(family),table:/GillSans/.test(family)}
   const rows=[...page.matchAll(/<text top="(\d+)" left="(\d+)" width="(\d+)" height="\d+" font="(\d+)">([\s\S]*?)<\/text>/g)]
    .map(([,top,left,w,font,text])=>({page:number,top:Number(top),left:Number(left),right:Number(left)+Number(w),...fonts[font],text:decode(text),lead:/^<b>/.test(text),column:Number(left)<width/2-10?0:1}))
    .filter(r=>r.text.trim()&&r.top<height*0.94)
   // A bullet is its own piece of text, a little above or below the line it belongs to.
   for(const dot of rows.filter(r=>r.text.trim()==='•')){
    const line=rows.filter(r=>r!==dot&&r.column===dot.column&&r.left>dot.left).sort((a,b)=>Math.abs(a.top-dot.top)-Math.abs(b.top-dot.top))[0]
    if(line&&Math.abs(line.top-dot.top)<12)line.text='• '+line.text.trim()
    dot.text=''
   }
   if(edition==='2014')for(const r of rows)if(!r.heading&&boxed.has(r.text.trim()))Object.assign(r,{heading:true,size:18})
   rows.sort((a,b)=>a.column-b.column||a.top-b.top||a.left-b.left)
   out.push(...rows.filter(r=>r.text.trim()))
  }
 }
 return out
}
function sections(doc){
 const all=lines(doc),found=[]
 // Compounds the document hyphenates in the middle of a line, such as "level-appropriate".
 const compounds=new Set((execFileSync('pdftotext',['-layout',doc.file,'-'],{stdio:['ignore','pipe','ignore'],maxBuffer:1e8}).toString().replace(/-?\u00ad?[\u2010\u2011]+/g,'-').toLowerCase().match(/[a-z]+-[a-z]+/g)||[]))
 const path_=[]
 let now
 for(const l of all){
  const last=now?.lines.at(-1)
  if(l.heading&&l.size>=17){
   if(now&&!now.lines.length&&now.size===l.size&&l.page===now.page&&l.top-now.top<l.size*1.8){now.title+=' '+l.text.trim();now.top=l.top;continue}
   while(path_.length&&path_.at(-1).size<=l.size)path_.pop()
   now={title:l.text.trim(),size:l.size,top:l.top,page:l.page,within:path_.map(p=>p.title),lines:[]}
   path_.push(now);found.push(now)
  }else if(now)(last&&l.table&&last.table&&Math.abs(l.top-last.top)<6&&l.page===last.page)?last.text=last.text.trim()+' | '+l.text.trim():now.lines.push({...l})
 }
 return found.map(s=>{
  let text='',table=false
  for(const l of s.lines){
   const t=l.text.trim()
   if(l.table||table||/^[•*]/.test(t)||l.lead&&/^[A-Z“][^.]{2,60}\.(?: |$)/.test(t)&&/[.!?”)]$/.test(text))text+='\n'+t
   else if(/[a-z]-$/.test(text)){
    // A hyphen at the end of a line is usually only a line break.
    const [head]=text.match(/[A-Za-z]+(?=-$)/)||[''],[tail]=t.match(/^[A-Za-z]+/)||['']
    text=compounds.has((head+'-'+tail).toLowerCase())?text+t:text.slice(0,-1)+t
   }else text+=(text&&!text.endsWith('—')?' ':'')+t
   table=l.table
  }
  return {title:s.title.replace(/\s+/g,' '),page:s.page,within:s.within.at(-1)||'',text:text.replace(/\ni \| o \| s[\s\S]*?pEll\n/,'\nIdentifying an Ongoing Spell. ').replace(/thunder-wave/gi,'thunderwave').replace(/ +([,.;])/g,'$1').replace(/ +/g,' ').replace(/ ?\n ?/g,'\n').trim()}
 }).filter(s=>s.text.length>40&&!skip.test(s.title)&&(!spellPage(doc.edition,s.page)||spells.has(s.title)))
}
const slug=t=>t.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
/** Tables and boxes that come out of the PDF in pieces, put back in reading order with the same words. */
function tidy(s){
 s.text=s.text.replace(/\nIdentifying an Ongoing Spell\.[\s\S]*$/,t=>'\n'+t.trim().replace(/-\n/g,'').replace(/\n/g,' '))
 if(s.title==='Cover'&&/\nDegree \|/.test(s.text))s.text=s.text.replace(/\nCover\nDegree[\s\S]*$/,`
Half Cover: +2 bonus to AC and Dexterity saving throws. Offered by another creature or an object that covers at least half of the target.
Three-Quarters Cover: +5 bonus to AC and Dexterity saving throws. Offered by an object that covers at least three-quarters of the target.
Total Cover: Can’t be targeted directly. Offered by an object that covers the whole target.`)
 return s
}
const rules=[],used=new Set()
for(const doc of documents)for(const s of sections(doc)){
 let id=doc.edition+':'+slug(s.title.replace(/ \[.*\]/,''))
 if(used.has(id))id+='-'+slug(s.within)
 while(used.has(id))id+='-2'
 used.add(id)
 rules.push({id,edition:doc.edition,...tidy(s)})
}
// Single passages from other chapters that players often ask about. One may run on to the next page: [edition, page, title, heading above it, first words, last words].
const singles=[
 ['2024',89,'Light Weapons','Properties','When you take the Attack action on your turn and attack with a Light weapon','unless that modifier is negative.'],
 ['2024',90,'Nick','Mastery Properties','When you make the extra attack of the Light property','only once per turn.'],
 ['2024',90,'Weapon Mastery','Properties','Each weapon has a mastery property','for the character.'],
 ['2024',99,'Potion of Healing','Adventuring Gear','This potion is a magic item.','regains 2d4 + 2 Hit Points.'],
 ['2024',125,'Divine Smite','Spell Descriptions','Casting Time: Bonus Action, which you take immediately after hitting','for each spell slot level above 1.'],
 ['2014',31,'Divine Smite','Paladin','Starting at 2nd level, when you hit a creature','an undead or a fiend.'],
 ['2014',68,'Potion of Healing','Adventuring Gear','A character who drinks the','takes an action.'],
 ['2024',89,'Ammunition','Weapon Properties','You can use a weapon that has the Ammunition property','of the attack'],
 ['2024',89,'Finesse Weapons','Weapon Properties','When making an attack with a Finesse weapon','for both rolls.'],
 ['2024',89,'Heavy Weapons','Weapon Properties','You have Disadvantage on attack rolls with a Heavy weapon','at least 13.'],
 ['2024',90,'Range of a Weapon','Weapon Properties','A Range weapon has a range in parentheses','beyond the long range.'],
 ['2024',90,'Reach Weapons','Weapon Properties','A Reach weapon adds 5 feet','Opportunity Attacks with it.'],
 ['2024',90,'Thrown Weapons','Weapon Properties','If a weapon has the Thrown property','melee attack with that weapon.'],
 ['2024',90,'Two-Handed Weapons','Weapon Properties','A Two-Handed weapon requires two hands','attack with it.'],
 ['2024',90,'Versatile Weapons','Weapon Properties','A Versatile weapon can be used','melee attack.'],
 ['2024',90,'Cleave','Weapon Mastery Properties','If you hit a creature with a melee attack roll using this weapon','once per turn.'],
 ['2024',90,'Graze','Weapon Mastery Properties','If your attack roll with this weapon misses','the ability modifier.'],
 ['2024',90,'Push','Weapon Mastery Properties','If you hit a creature with this weapon, you can push','Large or smaller.'],
 ['2024',90,'Sap','Weapon Mastery Properties','If you hit a creature with this weapon, that creature has','your next turn.'],
 ['2024',90,'Slow','Weapon Mastery Properties','If you hit a creature with this weapon and deal damage to it','exceed 10 feet.'],
 ['2024',90,'Topple','Weapon Mastery Properties','If you hit a creature with this weapon, you can force','Prone condition.'],
 ['2024',90,'Vex','Weapon Mastery Properties','If you hit a creature with this weapon and deal damage to the creature','your next turn.'],
 ['2024',92,'Wearing Armor without Training','Armor','If you wear Light, Medium, or Heavy armor','can’t cast spells.'],
 ['2024',92,'One Shield at a Time','Armor','A creature can wear only one suit of armor','at a time and wield only one Shield at a time.'],
 ['2014',60,'Using Inspiration','Personality and Background','If you have inspiration, you can expend it','that character inspiration.'],
 ['2014',63,'One Shield at a Time','Armor','You can benefit from only one','shield at a time.'],
 ['2014',64,'Ammunition','Weapon Properties','You can use a weapon that has the ammunition property','the battlefield.'],
 ['2014',64,'Finesse Weapons','Weapon Properties','When making an attack with a finesse weapon','for both rolls.'],
 ['2014',65,'Heavy Weapons','Weapon Properties','Small creatures have disadvantage','use effectively.'],
 ['2014',65,'Range of a Weapon','Weapon Properties','A weapon that can be used to make a ranged attack has a range','beyond the weapon’s long range.'],
 ['2014',65,'Reach Weapons','Weapon Properties','This weapon adds 5 feet to your reach','opportunity attacks with it.'],
 ['2014',65,'Thrown Weapons','Weapon Properties','If a weapon has the thrown property','finesse property.'],
 ['2014',65,'Two-Handed Weapons','Weapon Properties','This weapon requires two hands','attack with it.'],
 ['2014',65,'Versatile Weapons','Weapon Properties','This weapon can be used with one or two hands','melee attack.'],
]
for(const [edition,page,title,within,from,to] of singles){
 const text=execFileSync('pdftotext',['-f',String(page),'-l',String(page+1),documents.find(d=>d.edition===edition).file,'-'],{stdio:['ignore','pipe','ignore']}).toString()
  .replace(/\s+/g,' ').replace(/-?\u00ad?[\u2010\u2011]+/g,'-').replace(/\s*System Reference Document 5\.\d(?:\.\d)?\s*(?:\d+)?\s*/g,' ').replace(/\s+/g,' ')
 const start=text.indexOf(from),end=text.indexOf(to,start)
 if(start<0||end<0)throw Error('Not on page '+page+': '+title)
 rules.push({id:edition+':'+slug(title),edition,title,page,within,text:text.slice(start,end+to.length)})
}
writeFileSync('src/data/rules.json','[\n'+rules.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n')
console.log(rules.length+' rules, '+Math.round(JSON.stringify(rules).length/1024)+' KB')
