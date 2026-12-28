// Reads a printed character sheet by where things stand on the page. The text of a PDF comes in drawing order, so on
// Wizards' own sheets a class can be pages of text away from the word "Class" printed under it.
import {abilities,allClasses} from './character.mjs'

/** Labels without spaces, because printed sheets often break them into pieces: "character N ame". */
const labels=Object.entries({
 CharacterName:"(?:character|hero)(?:'s)?name",ClassLevel:'class(?:&|and|/|\\+)?levels?',Class:'class',Subclass:'subclass',Level:'(?:character)?level',Race:'race|species',
 'Spellcasting Ability':'spellcastingability','Spell Save DC':'spellsavedc','Spell Attack Bonus':'spellattackbonus|spellattack|spellattackmodifier',
 str:'strength',dex:'dexterity',con:'constitution',int:'intelligence',wis:'wisdom',cha:'charisma',
 other:"background|alignment|player(?:'s)?name|faction|experiencepoints|xp|proficiencybonus|inspiration|shield|modifier|score|armor|(?:max|current|temp)|spellcasting(?:class|modifier)?|appearance|age|height|weight|eyes|skin|hair",
}).map(([key,pattern])=>/** @type {[string,RegExp]} */([key,new RegExp('^(?:'+pattern+')$','i')]))
const labelOf=text=>labels.find(([,p])=>p.test(text.replace(/[\s:*­]/g,'')))?.[0]
const classes=new RegExp('\\b(?:'+allClasses.join('|')+')\\b','i')
/** @typedef {{text:string,x:number,end:number,y:number,label?:string}} Cell */

// Some files draw words without any space between them. Labels are compared without spaces, so a wrong one does no harm.
const split=(a,b)=>/\p{L}$/u.test(a.text)&&/^\d/.test(b.text)||a.part>3&&b.text.length>3
/** Pieces of text that stand together on one line. `y` grows downward. @returns {Cell[]} */
function cells(items){
 const rows=items.filter(i=>i.str&&(i.str.trim()||i.width<8)&&Math.abs(i.transform[1])<0.1*Math.abs(i.transform[0]||1)).map(i=>({text:i.str,x:i.transform[4],end:i.transform[4]+i.width,y:-i.transform[5],size:i.height||Math.abs(i.transform[3])||8}))
  .sort((a,b)=>Math.abs(a.y-b.y)<1.5?a.x-b.x:a.y-b.y)
 const out=[]
 for(const r of rows){
   const last=out.at(-1),gap=last?r.x-last.end:0
   if(last&&Math.abs(last.y-r.y)<1.5&&gap<0.9*r.size&&gap>-r.size){last.text+=(!/\s$/.test(last.text)&&r.text.trim()&&(gap>0.1*r.size||split(last,r))?' ':'')+r.text;last.end=Math.max(last.end,r.end);last.part=r.text.length}
   else if(r.text.trim())out.push({...r,part:r.text.length})
 }
 return out.map(c=>({...c,text:c.text.replace(/[−–]/g,'-').replace(/\s+/g,' ').trim()})).filter(c=>c.text).map(c=>({...c,label:labelOf(c.text)}))
}
const over=(a,b,slack=4)=>a.x<b.end+slack&&a.end>b.x-slack
/** The nearest text above or below a label, unless another label stands in between. */
function beside(page,label,up,reach=24,fits=/** @type {(t:string)=>boolean} */(()=>true)){
 const near=page.filter(c=>c!==label&&(up?label.y-c.y:c.y-label.y)>2&&Math.abs(c.y-label.y)<reach&&(over(c,label)||c.x>=label.x-4&&c.x<label.x+40)).sort((a,b)=>Math.abs(a.y-label.y)-Math.abs(b.y-label.y))
 return near[0]&&!near[0].label&&fits(near[0].text)?near[0].text:''
}
const mod=score=>Math.floor((score-10)/2)
/** The score of an ability. It shares a box with its modifier, and only one of the two numbers fits the other. */
function score(page,label){
 const numbers=page.filter(c=>c.y>label.y+2&&c.y<label.y+75&&c.x>label.x-14&&c.end<label.end+22&&/^[+-]? ?\d{1,2}$/.test(c.text)).map(c=>c.text.replace(' ',''))
 for(const s of numbers)if(/^\d/.test(s)&&numbers.some(m=>m!==s&&Number(m)===mod(Number(s))))return s
 return numbers.length===1&&/^\d/.test(numbers[0])&&Number(numbers[0])>5?numbers[0]:''
}
/**
 * Values of a printed sheet under the names of a fillable one. Nothing comes back unless a class name stands at a
 * label for the class, so a page that only looks like a sheet is left alone.
 * @param {any[][]} pages text items of each page @returns {Record<string,string>}
 */
export function readBoxes(pages){
 const sheets=pages.map(cells),out=/** @type {Record<string,string>} */({})
 let up
 for(const page of sheets)for(const l of page)if(up===undefined&&(l.label==='ClassLevel'||l.label==='Class'))
   for(const way of [true,false])if(up===undefined&&classes.test(beside(page,l,way)))up=way
 if(up===undefined)return out
 out.Printed='yes'
 for(const page of sheets)for(const l of page){
   if(!l.label||l.label==='other'||out[l.label])continue
   if(abilities.includes(l.label)){const n=score(page,l);if(n)out[l.label.toUpperCase()]||=n;continue}
   const left=()=>page.filter(c=>c.end<=l.x+2&&l.x-c.end<45&&Math.abs(c.y-l.y)<14).sort((a,b)=>b.end-a.end)[0]?.text||''
   const number=/^(?:Spell |Level)/.test(l.label)&&l.label!=='Spellcasting Ability'?t=>/^[+-]?\d{1,2}$/.test(t):undefined
   const value=beside(page,l,up,24,number)||(number?beside(page,l,!up,24,number)||(number(left())?left():''):'')
   if(/^Class/.test(l.label)&&!classes.test(value))continue
   if(value)out[l.label]=value.slice(0,80)
 }
 // On the page with the spell list a name in a box of its own is a spell, even an everyday word such as "Light".
 const lists=sheets.filter(page=>page.some(c=>/^spell ?save ?dc$|prepared spells/i.test(c.text)))
 if(lists.length)out['Spell boxes']=lists.flatMap(page=>page.filter(c=>!c.label).map(c=>c.text)).join('\n').slice(0,6000)
 return out
}
