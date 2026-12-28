// Reading and searching uploaded text on the device. A document is split into passages, and only the few that
// match a question are ever offered to the AI, after the player agrees.
import {readBoxes} from './boxes.mjs'
import {tokens} from './search.mjs'

export const MAX_BYTES=15*1024*1024,MAX_PAGES=150,MAX_TEXT=400000
/** @typedef {{id:string,name:string,kind:string,pages:{page:number,text:string}[],fields?:Record<string,string>,added:number,cut?:boolean}} Doc */

export const kindOf=(name,type='')=>/\.pdf$/i.test(name)||type==='application/pdf'?'pdf':/\.docx$/i.test(name)?'docx':/\.(?:md|markdown)$/i.test(name)?'markdown':/\.txt$/i.test(name)||type.startsWith('text/')?'text':''
const tidy=t=>t.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g,'').replace(/[ \t]+/g,gap=>gap.includes('\t')?'\t':' ').replace(/\n{3,}/g,'\n\n').trim()
/** Limit the total text and drop invisible characters, which can hide instructions from the player. */
export function clip(pages){
 let left=MAX_TEXT,cut=false
 const out=[]
 for(const p of pages){
   const text=tidy(p.text)
   if(!text)continue
   if(left<=0){cut=true;break}
   if(text.length>left)cut=true
   out.push({page:p.page,text:text.slice(0,left)});left-=text.length
 }
 return {pages:out,cut}
}

/** Passages of a few sentences, each with its page number. */
export function chunk(doc,size=700){
 const out=[]
 for(const {page,text} of doc.pages){
   let now=''
   const push=()=>{if(now.trim())out.push({doc:doc.name,page,text:now.trim()});now=''}
   for(const part of text.split(/\n\s*\n|(?<=[.!?…])\s+(?=[\p{Lu}\p{Lo}"“])/u)){
     for(let i=0;i<part.length;i+=size){
       const piece=part.slice(i,i+size)
       if(now.length+piece.length>size)push()
       now+=(now?' ':'')+piece.replace(/\s+/g,' ')
     }
   }
   push()
 }
 return out
}
const hebrewWords=t=>(t.match(/[א-ת]{3,}/g)||[]).map(w=>w.replace(/^[והבכלמש](?=[א-ת]{3})/,''))
const words=t=>[...tokens(t),...hebrewWords(t)]
/** The passages that best match a question. With no match, the opening of each document gives the gist. */
export function passages(docs,question,count=3){
 const all=docs.flatMap(d=>chunk(d))
 if(!all.length)return []
 const wanted=new Set(words(question)),rows=all.map(p=>words(p.text))
 const df=new Map()
 for(const r of rows)for(const w of new Set(r))if(wanted.has(w))df.set(w,(df.get(w)||0)+1)
 const scored=all.map((p,i)=>({...p,at:i,score:[...new Set(rows[i])].reduce((n,w)=>n+(df.has(w)?Math.log(1+all.length/df.get(w)):0),0)/Math.sqrt(20+rows[i].length)}))
 const hits=scored.filter(p=>p.score>0).sort((a,b)=>b.score-a.score||a.at-b.at).slice(0,count)
 return hits.length?hits:docs.map(d=>chunk(d)[0]).filter(Boolean).slice(0,count)
}

/**
 * The part of the player's own text that suggestions can draw on. Short texts count as a whole. Of a long one, the
 * passages about the character and the question come first, wherever they stand.
 */
export function suiting(docs,question,most=12000){
 const all=docs.flatMap(d=>d.pages.map(p=>p.text)).join('\n')
 if(all.length<=most)return all
 const rows=docs.flatMap(d=>chunk(d)),about=new Set(words(question))
 // Sentences that repeat through a journal say little about the character. First-person ones say more.
 const df=new Map(),sets=rows.map(p=>new Set(words(p.text)))
 for(const s of sets)for(const w of s)df.set(w,(df.get(w)||0)+1)
 const scored=rows.map((p,i)=>{
   const own=(p.text.match(/\b(?:I|me|my|myself|he|she|they|his|her|their)\b|(?<![א-ת])(?:אני|שלי|אותי|הוא|היא)(?![א-ת])/g)||[]).length
   let rare=0,asked=0
   for(const w of sets[i]){const k=Math.log(rows.length/df.get(w));rare+=k;if(about.has(w))asked+=k}
   return {p,i,score:(rare+3*asked)*(1+Math.min(own,8)/4)/Math.sqrt(20+sets[i].size)}
 }).sort((a,b)=>b.score-a.score||a.i-b.i)
 const kept=[]
 let left=most
 for(const r of scored){if(r.p.text.length>left)break;kept.push(r);left-=r.p.text.length+1}
 return kept.map(r=>r.p.text).join('\n')
}

/** Text and form fields of an opened PDF. `each` hears about every page before it is read. */
export async function pdfPages(/** @type {any} */doc,each=/** @type {(page:number,count:number)=>void} */(()=>{})){
 const pages=[],printed=[],/** @type {Record<string,string>} */fields={},count=Math.min(doc.numPages,MAX_PAGES)
 for(let n=1;n<=count;n++){
   each(n,count)
   const page=await doc.getPage(n),{items}=await page.getTextContent()
   for(const a of await page.getAnnotations()){
     // Text typed on top of a sheet with a browser or a PDF reader.
     if(a.subtype==='FreeText')(a.contentsObj?.str||'').split(/\r\n?|\n/).forEach((str,i)=>items.push({str,width:a.rect[2]-a.rect[0],height:9,transform:[9,0,0,9,a.rect[0],a.rect[3]-10-11*i],hasEOL:true}))
     if(a.fieldName&&typeof a.fieldValue==='string'&&a.fieldValue.trim()&&Object.keys(fields).length<600)fields[String(a.fieldName).slice(0,80)]=a.fieldValue.slice(0,20000)
   }
   if(n<=8)printed.push(items)
   pages.push({page:n,text:pageText(items)})
   page.cleanup()
 }
 // A sheet that was printed or typed on has no fields, so its boxes are read by position.
 return {pages,fields:Object.keys(fields).length>3?fields:{...readBoxes(printed),...fields},more:doc.numPages>count}
}
// Wide gaps on a line are kept as tabs, so columns of a sheet stay apart.
function pageText(items){
 let text='',size=10
 for(const i of items)if('str' in i){
   if(i.str.trim())size=i.height||size
   text+=(i.str.trim()||i.width<Math.max(8,1.2*size)?i.str:'\t')+(i.hasEOL?'\n':' ')
 }
 return text
}

/** Word files are ZIP archives. Only the main text is read: no macros, links or pictures. */
export async function docxText(/** @type {ArrayBuffer} */buffer){
 const view=new DataView(buffer),bytes=new Uint8Array(buffer)
 let end=bytes.length-22
 while(end>=0&&view.getUint32(end,true)!==0x06054b50)end--
 if(end<0)throw Error('not a Word file')
 let at=view.getUint32(end+16,true)
 for(let n=view.getUint16(end+10,true);n>0&&view.getUint32(at,true)===0x02014b50;n--){
   const method=view.getUint16(at+10,true),size=view.getUint32(at+20,true),nameLength=view.getUint16(at+28,true)
   const name=new TextDecoder().decode(bytes.subarray(at+46,at+46+nameLength)),start=view.getUint32(at+42,true)
   if(name==='word/document.xml'){
     const from=start+30+view.getUint16(start+26,true)+view.getUint16(start+28,true),packed=bytes.slice(from,from+size)
     return xmlText(method?await inflate(packed):new TextDecoder().decode(packed))
   }
   at+=46+nameLength+view.getUint16(at+30,true)+view.getUint16(at+32,true)
 }
 throw Error('not a Word file')
}
// Stops early, so a small file can't unpack into gigabytes.
async function inflate(packed,limit=20*1024*1024){
 const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),decoder=new TextDecoder()
 let out='',total=0
 for(;;){
   const {done,value}=await reader.read()
   if(done)return out+decoder.decode()
   total+=value.length
   if(total>limit){await reader.cancel();throw Error('too large')}
   out+=decoder.decode(value,{stream:true})
 }
}
const entities={lt:'<',gt:'>',quot:'"',apos:"'",amp:'&'}
const xmlText=xml=>xml.replace(/<w:(?:instrText|delText)[^>]*>[\s\S]*?<\/w:(?:instrText|delText)>/g,'').replace(/<\/w:p>\s*<\/w:tc>/g,'\t').replace(/<\/w:tr>/g,'\n').replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g,'').replace(/<w:tab\/>/g,'\t').replace(/<w:br[^>]*\/>/g,'\n').replace(/<\/w:p>/g,'\n').replace(/<[^>]+>/g,'')
 .replace(/&(?:(lt|gt|quot|apos|amp)|#(\d+)|#x([\da-f]+));/gi,(_,name,dec,hex)=>name?entities[name.toLowerCase()]:String.fromCodePoint(Math.min(0x10ffff,dec?+dec:parseInt(hex,16))))
