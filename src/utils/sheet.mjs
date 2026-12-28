// Turns the text of a character sheet or a story into a first draft of a profile. Layouts differ a lot, so labels
// are matched to values beside, below or above them. The player always checks the draft before it is saved.
import {readCharacters} from './request.mjs'
import {abilities,allClasses,blank,longFields,short,simple,whole} from './character.mjs'

const species=['Aarakocra','Aasimar','Bugbear','Centaur','Changeling','Dhampir','Dragonborn','Drow','Dwarf','Eladrin','Elf','Fairy','Firbolg','Genasi','Giff','Githyanki','Githzerai','Gnome','Goblin','Goliath','Half-Elf','Half-Orc','Halfling','Harengon','Hobgoblin','Human','Kalashtar','Kenku','Kobold','Leonin','Lizardfolk','Loxodon','Minotaur','Orc','Owlin','Satyr','Shifter','Tabaxi','Tiefling','Tortle','Triton','Warforged','Yuan-ti']
const hebrewSpecies={'אלף':'Elf','אלפית':'Elf','גמד':'Dwarf','גמדה':'Dwarf','אנושי':'Human','אנושית':'Human','בן אדם':'Human','בת אדם':'Human','זוטון':'Halfling','האפלינג':'Halfling','טיפלינג':'Tiefling','דרקוני':'Dragonborn','גנום':'Gnome','חצי אלף':'Half-Elf','חצי אורק':'Half-Orc'}
/** Labels by what they hold. The last group only marks where another value ends. */
const labels=Object.entries({
 name:"character(?:'s)? name|name|hero(?:'s)? name|שם(?: ה?דמות)?",
 species:'race|species|ancestry|lineage|גזע|מין',
 class:'class(?:es)?(?: ?(?:&|and|/|\\+)? ?levels?)?|class\\(es\\)|מקצוע(?: ו?רמה)?|מחלקה|קלאס',
 level:'(?:character |total )?(?:level|lvl)|רמה|דרגה',
 subclass:'subclass|archetype|תת[- ]?(?:מקצוע|מחלקה|קלאס)',
 str:'str(?:ength)?|כוח',dex:'dex(?:terity)?|זריזות',con:'con(?:stitution)?|חוסן|חוסן גופני',int:'int(?:elligence)?|תבונה|אינטליגנציה',wis:'wis(?:dom)?|חוכמה|חכמה',cha:'cha(?:risma)?|כריזמה',
 ability:'spell ?casting ability|spell ability',
 dc:'spell ?(?:casting )?save dc|spell dc|save dc',
 attack:'spell ?(?:casting )?(?:attack|atk)(?: (?:bonus|modifier|mod))?',
 feats:'feats?|כישרונות',features:'(?:class )?features(?: (?:&|and) traits)?|features (?:&|and) traits|תכונות',
 equipment:'equipment|inventory|gear|ציוד',personality:'personality(?: traits?)?|אישיות',
 backstory:'(?:character )?back ?story|background story|history|(?:my )?story|סיפור(?: ה?רקע)?|רקע',
 spells:'(?:known |prepared )?(?:spells|cantrips)(?: known| prepared| list)?|(?:always )?prepared|spells? (?:&|and) cantrips|cantrips (?:&|and) spells|לחשים',
 other:"background|alignment|player(?:'s)? name|experience(?: points)?|xp|ideals?|bonds?|flaws?|appearance|notes?|proficienc(?:y|ies)(?: bonus)?|proficiencies (?:&|and) languages|languages|skills|saving throws|ability scores?|armor class|ac|initiative|speed|hit points(?: maximum)?|current hit points|hp|hit dice|attacks|actions|treasure|allies(?: (?:&|and) organi[sz]ations)?|age|height|weight|eyes|skin|hair|deity|faith|size|gender|pronouns|campaign|character sheet|senses|weapons|passive perception|inspiration|death saves|נטייה|שחקן|גיל|הערות"
}).map(([key,pattern])=>/** @type {[string,RegExp]} */([key,new RegExp('^(?:'+pattern+')$','i')]))
const labelOf=cell=>{const t=cell.replace(/[:：]\s*$/,'').replace(/^[#*_\s]+|[*_\s]+$/g,'').trim();return t&&t.length<40?labels.find(([,p])=>p.test(t))?.[0]:undefined}
/** Markdown tables and emphasis become the same rows and labels as any other text. */
const unmark=text=>text.split('\n').filter(l=>!/^\s*\|?[\s:|-]*-{3,}[\s:|-]*$/.test(l)).map(l=>(/^\s*\|.*\|\s*$/.test(l)||/ \| /.test(l)?l.replace(/\s*\|\s*/g,'\t'):l).replace(/\*\*|__|^\s*#{1,6} /g,'')).join('\n')
const digits=/^[+-]?\d{1,3}$/

/** Values that stand next to a known label, by label. A value may be beside, below or above it. */
function labelled(text){
 const rows=text.split('\n').map(l=>l.split('\t').map(c=>c.trim()).filter(Boolean)).filter(r=>r.length)
 const out=/** @type {Record<string,string>} */({}),put=(key,value)=>{if(key!=='other'&&value&&!out[key]&&!labelOf(value))out[key]=value.trim()}
 // "Label: value", with or without several on one line.
 for(const row of rows)for(const cell of row){
   const m=cell.match(/^([^:：]{2,40}?)\s*[:：]\s*(.+)$/)||cell.match(/^([^–]{2,40}?)\s+[–-]\s+(.+)$/)
   const key=m&&labelOf(m[1])
   if(key)put(key,m[2])
 }
 // A row of labels above a row of values, then a label with its value in the next cell.
 rows.forEach((row,i)=>{
   const keys=row.map(labelOf),next=rows[i+1]
   if(row.length>1&&keys.every(Boolean)&&next?.length===row.length&&!next.some(labelOf)){keys.forEach((k,j)=>put(k,next[j]));return}
   keys.forEach((k,j)=>{if(k&&j+1<row.length&&!keys[j+1])put(k,row[j+1])})
 })
 // Boxes print the label under the value on some sheets and above it on others. The class box tells which.
 const flat=rows.map(r=>r.join(' ')),alone=rows.map(r=>r.length===1?labelOf(r[0]):undefined),names=new RegExp('\\b(?:'+allClasses.join('|')+')\\b','i')
 const at=alone.indexOf('class'),above=at>0&&names.test(flat[at-1])&&!alone[at-1]
 alone.forEach((key,i)=>{
   if(!key||longFields[key]||key==='spells')return
   if(abilities.includes(key)){
     // The score and its modifier share a box. The modifier has a sign or doesn't fit the other number.
     const near=[...(flat.slice(i+1,i+3)),...(flat.slice(Math.max(0,i-2),i).reverse())].filter(t=>digits.test(t))
     const pair=[near.slice(0,2),near.slice(2,4)].find(p=>p.length)||[]
     put(key,pair.find(t=>!/^[+-]/.test(t)&&pair.every(o=>o===t||Number(o)===Math.floor((Number(t)-10)/2)))||pair.find(t=>/^\d+$/.test(t)))
   }else{
     const order=above?[i-1]:[i+1]
     for(const j of order)if(flat[j]&&!alone[j]&&flat[j].length<80)put(key,flat[j])
   }
 })
 return out
}
/** The text under a heading, up to the next one. A story keeps its paragraphs, other parts end at an empty line. */
function section(text,key,max,all=false){
 const lines=text.split('\n'),out=[]
 for(let i=0;i<lines.length&&(all||!out.length);i++){
   const inline=lines[i].match(/^([^:：]{2,40}?)\s*[:：]\s*(.*)$/),own=labelOf(lines[i])===key
   if(!own&&!(inline&&labelOf(inline[1])===key))continue
   if(!own&&inline?.[2])out.push(inline[2])
   for(let j=i+1;j<lines.length;j++){
     const line=lines[j].trim(),label=line.match(/^([^:：]{2,40}?)\s*[:：]/)
     if(labelOf(line)||label&&(labelOf(label[1])||key!=='backstory'&&/^[A-Z][A-Za-z &/]+$/.test(label[1])))break
     if(!line&&out.length&&key!=='backstory')break
     out.push(line)
   }
   while(out.length&&!out.at(-1))out.pop()
 }
 return out.join('\n').trim().slice(0,max)
}
const pickField=(fields,...patterns)=>{for(const p of patterns){const key=Object.keys(fields).find(k=>p.test(k.trim())&&String(fields[k]).trim());if(key)return String(fields[key]).trim()}return ''}
const wellKnown={Wizard:['Bladesinger','Bladesinging','Chronurgy','Graviturgy','Order of Scribes','War Magic'],Rogue:['Assassin','Thief','Swashbuckler','Mastermind','Soulknife','Phantom','Scout','Arcane Trickster'],Fighter:['Champion','Battle Master','Echo Knight','Samurai','Cavalier','Rune Knight','Eldritch Knight'],Ranger:['Gloom Stalker','Beast Master','Hunter'],Warlock:['Hexblade','Archfey','Fathomless']}
// Most classes name their subclasses in one style.
const styles={Bard:/\bCollege of (?:the )?[A-Z]\w+/,Druid:/\bCircle of (?:the )?[A-Z]\w+/,Paladin:/\bOath of (?:the )?[A-Z]\w+/,Cleric:/\b(?!Divine)[A-Z]\w+ Domain\b/,Monk:/\b(?:Way|Warrior) of (?:the )?[A-Z]\w+(?: [A-Z]\w+)?/,Barbarian:/\bPath of (?:the )?[A-Z]\w+(?: [A-Z]\w+)?/}
function subclassIn(name,text,spells){
 const lower=' '+simple(text)+' ',has=n=>lower.includes(' '+simple(n)+' ')
 const entry=[...new Set(spells.flatMap(s=>s.subclasses||[]))].filter(e=>e.startsWith(name+' · ')).map(e=>e.split(' · ')[1]).find(has)
 return entry||(wellKnown[name]||[]).find(has)||text.match(styles[name]||/$^/)?.[0]||''
}
const classPattern='wizard|cleric|druid|bard|sorcerer|warlock|paladin|ranger|artificer|fighter|rogue|monk|barbarian'
/** Who the text says its own character is. Classes of other people in a story don't count. */
function described(text,spells){
 const sentences=text.slice(0,12000).split(/(?<=[.!?])\s|\n/).filter(s=>s.trim())
 for(const [i,sentence] of sentences.entries()){
   const own=/\b(?:I am|I['’]m|my character)\b|אני|הדמות/i.test(sentence)
   // The opening line introduces the character. Later on only "he is a..." does, not a queen or a village wizard.
   if(!own&&!(i<2&&new RegExp('\\b(?:'+classPattern+')\\b.{0,30}\\d|\\d.{0,30}\\b(?:'+classPattern+')\\b','i').test(sentence)&&/^\P{L}*\p{Lu}/u.test(sentence)&&!/^\W*(?:the|there|once)\b/i.test(sentences[0]))&&!/\b(?:he|she|they)(?: is| are|['’]s|['’]re) (?:an? |now )/i.test(sentence))continue
   if(!own&&new RegExp('\\b(?:the|their|his|her) (?:\\w+ )?(?:'+classPattern+')\\b','i').test(sentence))continue
   const {characters}=readCharacters(sentence.split(/\bbut (?:his|her|their|my)\b/)[0].replace(/(\w+) \(([^)]{3,40})\) (\d{1,2})\b/g,'$2 $1 $3'),spells)
   if(characters.length)return characters
 }
 return []
}
const person="(\\p{Lu}[\\p{L}'’-]+(?: \\p{Lu}[\\p{L}'’-]+)?)"
/** A name given in a sentence. "I am Thorne" counts, "I am Human" doesn't. */
function namedIn(text){
 for(const p of ['\\b(?:[Mm]y name is|I am called|(?:character|hero|heroine)(?: is|,)? (?:named|called)) '+person,"\\bI(?: am|['’]m) "+person+'(?=[,.])','^\\s*'+person+' (?:is|was) an? '])
   {const name=text.match(new RegExp(p,'u'))?.[1];if(name&&!allClasses.includes(name)&&!species.includes(name)&&!/^(?:The|There|He|She|It|They|This|My)\b/.test(name))return name}
 return text.match(/(?:קוראים לי|שמי|השם שלי(?: הוא)?) ([א-ת]{2,}(?:[ -][א-ת]{2,})?)(?= ו?אני|[,.\n]|$)/)?.[1]
}
// Words that are printed on empty sheets. They are never someone's name, species or story.
const printed=/\b(?:class|levels?|player name|character name|background|alignment|experience points|faction|race|subclass|saving throws?|proficiency|(?:atk|attack) bonus|atk|damage|max|current|failures|successes|acrobatics|athletics|arcana|investigation|sleight of hand|copper|cp|gp|attunement|humanoid|name)\b/i
const clean=values=>Object.fromEntries(Object.entries(values).filter(([k,v])=>!['name','species','subclass'].includes(k)||!printed.test(v=v.split(/[.,;(|]\s/)[0])&&!(k==='name'&&/[/()+\d]/.test(v))))
const stock=/^(?:history|nature|religion|insight|medicine|perception|survival|deception|intimidation|performance|persuasion|stealth|animal handling|light|medium|heavy|shields)(?: \((?:str|dex|con|int|wis|cha)\))?$/i
/** Mostly headings and printed words: the sheet itself, not what someone wrote on it. */
const template=text=>{const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);return lines.filter(l=>l.length<60&&(printed.test(l)||labelOf(l)||stock.test(l)||/^\P{Ll}*$/u.test(l)&&!/[א-ת]/.test(l))).length>lines.length/2}
/**
 * Ready-made characters, such as those on D&D Beyond, look like a stat block: "Elf Wizard 5" as the title,
 * "Medium humanoid (high elf)", and two rows of scores such as "10 (+0)".
 */
function statBlock(text){
 const out=/** @type {Record<string,string>} */({}),pairs=[...text.matchAll(/(?<!\d)(\d{1,2}) ?\( ?([+−–-]?) ?(\d) ?\)/g)].map(m=>({at:m.index,score:m[1],fits:Math.floor((Number(m[1])-10)/2)===Number((/[−–-]/.test(m[2])?'-':'')+m[3])}))
 const from=text.search(/\bSTR\s+DEX\s+CON\b/i),six=pairs.filter(p=>p.at>from).slice(0,6)
 // Some of the official ones have a wrong modifier, so one is forgiven.
 if(from<0||six.length<6||six.filter(p=>p.fits).length<5)return out
 abilities.forEach((a,i)=>{out[a]=six[i].score})
 const title=[...text.matchAll(new RegExp('^((?:\\p{Lu}[\\p{L}\'’-]+\\s+){0,3})('+allClasses.join('|')+') (\\d{1,2})\\s*$','gmu'))]
 if(new Set(title.map(m=>m[2]+m[3])).size===1)out.class=title[0][2]+' '+title[0][3]
 const kind=text.match(/\b(?:Tiny|Small|Medium|Large) \w+ \(([^)\n]{3,40})\)/)?.[1]
 if(kind)out.species=kind.replace(/(^|[\s-])\p{Ll}/gu,l=>l.toUpperCase())
 return out
}
/**
 * A first draft of a profile from a document. Form fields of a fillable sheet are the most reliable, then
 * labelled values, then prose.
 */
export function extract(source,filled={},spells=/** @type {any[]} */([])){
 const text=unmark(source),fields=/** @type {Record<string,string>} */(Object.fromEntries(Object.entries(filled).map(([k,v])=>[k.replace(/_/g,' '),v])))
 const c=blank(),found=[],known=fields.Printed?{}:{...clean(labelled(text)),...statBlock(text)},everything=text+'\n'+Object.values(fields).join('\n')
 const set=(name,value)=>{if(value!==undefined&&value!==''){c[name]=value;found.push(name)}}
 const level=pickField(fields,/^class ?(?:&|and|\/)? ?level/i,/^class/i)||known.class||''
 const total=whole((pickField(fields,/^(?:character )?level$/i)||known.level||'').match(/^\d+/)?.[0],1,20)
 let rows=/** @type {any[]} */([...level.matchAll(/([A-Za-z]+)[^\dA-Za-z]{0,4}(?:\([^)]*\)\s*)?(\d{1,2})?/g)].map(m=>({class:allClasses.find(k=>k.toLowerCase()===m[1].toLowerCase()),level:whole(m[2],1,20)})).filter(r=>r.class))
 if(!rows.length&&level)rows=readCharacters('אני '+level+' I am a '+level,spells).characters.map(r=>({class:r.class,level:r.level}))
 if(!rows.length)rows=described(text,spells)
 if(rows.length){
   const stated=pickField(fields,/^(?:sub ?class|archetype)$/i)||known.subclass||''
   // "Warlock (Hexblade) 7" names the subclass beside the class.
   const alone=rows.length===1&&(total||whole(level.match(/\d{1,2}/)?.[0],1,20))
   c.classes=rows.slice(0,5).map((r,i)=>({class:r.class,level:r.level||alone||1,subclass:!i&&stated||r.subclass?.split(' · ')[1]||subclassIn(r.class,level,spells)||subclassIn(r.class,everything,spells)}))
   found.push('classes')
 }
 // A title on its own counts as the name only when the text describes a character.
 const first=text.split('\n').map(l=>l.trim()).find(Boolean)||'',title=rows.length&&/^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,3}$/u.test(first)&&!labelOf(first)&&!/\b(?:sheet|character|story|chapter|the|my|journal|campaign|traits|features)\b/i.test(first)?first:''
 set('name',short(pickField(fields,/^character ?name/i,/^name$/i)||(known.name||'').split(/[.,;(|]\s/)[0]||namedIn(text)||title,60))
 const race=pickField(fields,/^(?:race|species)\b/i)||known.species||''
 set('species',short(hebrewSpecies[race]||race,60)||(rows.length?species.filter(s=>new RegExp('\\b'+s+'\\b','i').test(text)).sort((a,b)=>b.length-a.length)[0]:'')||'')
 for(const a of abilities){
   const long={str:'ength',dex:'terity',con:'stitution',int:'elligence',wis:'dom',cha:'risma'}[a]
   const main=pickField(fields,new RegExp('^'+a+'(?:'+long+')?(?: ?score)?$','i')),small=pickField(fields,new RegExp('^'+a+'(?:'+long+')? ?mod(?:ifier)?$','i'))
   // Many people write the modifier in the big box and the score in the small one.
   const swapped=/^\d{1,2}$/.test(small)&&Number(main)===Math.floor((Number(small)-10)/2)&&Number(small)!==Math.floor((Number(main)-10)/2)
   const n=whole((swapped?small:main)||known[a]?.match(/^\d{1,2}/)?.[0]||!fields.Printed&&text.match(new RegExp('\\b'+a+'(?:'+long+')?\\b\\s*(?:score)?\\s*[:=]?\\s*(\\d{1,2})\\b(?!\\s*(?:/|feet|ft))','i'))?.[1]||undefined,1,30)
   if(n!==undefined){c.abilities[a]=n;if(!found.includes('abilities'))found.push('abilities')}
 }
 const number=v=>v?.match(/^[+-]?\d{1,2}(?!\d)/)?.[0].replace('+','')
 set('saveDC',whole(number(pickField(fields,/spell ?(?:save ?)?dc/i))??number(known.dc)??text.match(/spell save dc\s*(?:is|of|[:=])?\s*(\d{1,2})/i)?.[1],1,40))
 set('attackBonus',whole(number(pickField(fields,/spell ?(?:atk|attack)(?: ?bonus)?(?: ?\d+)?$/i))??number(known.attack)??text.match(/spell attack(?: bonus| modifier)?\s*(?:is|of|[:=])?\s*\+?(\d{1,2})/i)?.[1],-5,30))
 const ability=simple(pickField(fields,/^spell ?(?:casting ?)?ability/i)||known.ability||'').slice(0,3)
 if(abilities.includes(ability))set('spellAbility',ability)
 for(const [name,pattern] of /** @type {[string,RegExp][]} */([['feats',/^feats?$/i],['features',/^feat\+?traits|^features/i],['equipment',/^equipment/i],['personality',/^personality/i],['backstory',/^back ?story/i]]))
{const own=section(text,name,longFields[name]);set(name,short(pickField(fields,pattern)||(template(own)?'':own),longFields[name]))}
 // Prose without any labels is a backstory.
 if(!c.backstory&&text.trim().length>80&&!found.includes('abilities')&&!template(text))set('backstory',short(text.replace(/\t/g,' '),longFields.backstory))
 // Short everyday words such as "light" or "aid" need a labelled spell list to count.
 const plain=' '+simple(everything)+' ',list=' '+simple(Object.entries(fields).filter(([k])=>/^spells?\b|^spell ?\d* ?name/i.test(k)&&k!=='Spell boxes').map(([,v])=>v).join(' | ')+' '+section(text,'spells',3000,true))+' '
 const boxes=new Set((fields['Spell boxes']||'').split('\n').map(simple))
 // Printed sheets describe later levels too, so a spell mentioned in passing has to be within reach.
 const reach=Math.min(9,Math.ceil((c.classes.reduce((n,r)=>n+(r.class?r.level:0),0)||20)/2))
 const spellIds=spells.filter(s=>{const n=' '+simple(s.name)+' ';return list.includes(n)||boxes.has(n.trim())||s.name.includes(' ')&&s.level<=reach&&plain.includes(n)}).map(s=>s.id)
 return {character:c,found,spellIds}
}
