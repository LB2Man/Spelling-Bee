import {useRef,useState} from 'react'
import type {Spell,Book} from '../types'
import {askServer,explain,recommend} from '../utils/assistant.mjs'
import {level} from '../utils/library'
import './beeatrice.css'
import sources from '../data/sources.json' with {type:'json'}
const bookNames:Record<string,string>=sources

type Turn={question:string,ids:string[],note:string,he:boolean,reasons?:string[],message?:string,failure?:string}
const key='bee:finder:v1'
function history():Turn[]{
 try {const rows=JSON.parse(localStorage.getItem(key)||'[]')
 return Array.isArray(rows)?rows.filter(t=>t&&typeof t.question==='string'&&typeof t.note==='string'&&Array.isArray(t.ids)).slice(-8):[]}catch{return []}
}
export function Beeatrice({spells,book,star,failed}:{spells:Spell[],book?:Book,star:(s:Spell)=>void,failed:boolean}){
 const panel=useRef<HTMLDialogElement>(null)
 const [turns,set]=useState(history)
 const [q,edit]=useState('')
 const [busy,wait]=useState(false)
 const [useAI,allow]=useState(()=>{try{return localStorage.getItem('bee:localOnly')!=='yes'}catch{return true}})
 const [caster,choose]=useState('')
 const [max,limit]=useState(9)
 const [focus,toggle]=useState(false)
 const [skip,hide]=useState(false)
 function save(next:Turn[]){
   set(next)
   try{if(next.length)localStorage.setItem(key,JSON.stringify(next));else localStorage.removeItem(key)}catch{}
 }
 async function ask(){
   const question=q.trim()
   if(!question||busy||failed)return
   wait(true)
   const exclude=skip&&book?book.spells:[]
   const result=await recommend({spells,question,max,caster,exclude,focus,ask:useAI?askServer:undefined})
   const via={ai:'Gemini',catalog:'Catalog',local:result.failure?'Local matches':'Local'}[result.via]
   const note=[result.intent,via,...result.filters].filter(Boolean).join(' · ')
   save([{question,ids:result.ids,note,he:/[א-ת]/.test(question),reasons:result.reasons,message:result.message,failure:result.failure},...turns].slice(0,8))
   edit('');wait(false)
   requestAnimationFrame(()=>panel.current?.querySelector('article')?.scrollIntoView({block:'start'}))
 }
 return <>
 <button className="beeLaunch" onClick={()=>panel.current?.showModal()}>🐝 Ask Beeatrice</button>
 <dialog className="beeChat" ref={panel} aria-label="Beeatrice">
 <header><strong>🐝 Beeatrice</strong><button disabled={busy} onClick={()=>save([])}>Clear history</button><button aria-label="Close Beeatrice" onClick={()=>panel.current?.close()}>✕</button></header>
 <p>Bzzzt! Tell me your class, level and what you want to do. Try “I want a big boom” or “List Warlock spells from Warcraft.”</p>
 <form onSubmit={e=>{e.preventDefault();void ask()}}>
 <textarea dir="auto" disabled={busy} maxLength={600} value={q} onChange={e=>edit(e.target.value)} placeholder="I’m a level 5 Wizard. Help me escape without concentration."/>
 <div><select aria-label="Class" value={caster} onChange={e=>choose(e.target.value)}><option value="">Detect class</option>{[...new Set(spells.flatMap(s=>s.classes))].sort().map(c=><option key={c}>{c}</option>)}</select>
 <select aria-label="Highest spell level" value={max} onChange={e=>limit(+e.target.value)}>{Array.from({length:10},(_,i)=><option key={i} value={i}>{i?'Up to spell level '+i:'Cantrips only'}</option>)}</select></div>
 <label><input type="checkbox" checked={focus} onChange={()=>toggle(!focus)}/> No concentration</label>
 {book&&<label><input type="checkbox" checked={skip} onChange={()=>hide(!skip)}/> Skip spells in {book.name}</label>}
 <small>{useAI?'AI recommendations send your question and eligible spell details to Google Gemini. Google may use them to improve its products.':'Local search uses simpler matching on this device.'} Last 8 searches saved here.</small>
 <button type="button" disabled={busy} onClick={()=>{try{localStorage.setItem('bee:localOnly',useAI?'yes':'no')}catch{}allow(!useAI)}}>{useAI?'Switch to local only':'Switch to AI search'}</button>
 <button disabled={failed||busy||!q.trim()}>{failed?'Reload to check DM rules':busy?'Searching…':'Find spells →'}</button>
 </form>
 <section aria-live="polite">{turns.map(({question,ids,note,he,reasons,message,failure},i)=>{
 const rows=spells.filter(s=>ids.includes(s.id)).sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id))
 return <article key={i+question}><b dir="auto">{question}</b>
 <button type="button" className="beeRefine" disabled={busy||!!q.trim()} onClick={()=>{edit(question.slice(0,599)+' ');panel.current?.querySelector('textarea')?.focus()}}>Refine search</button>
 <small>{note}</small>
 {failure&&<p className="beeNotice" dir={he?'rtl':undefined}>{explain(failure,he)} {he?'בינתיים, אלה התאמות פשוטות יותר מהספרייה, בלי AI.':'These are simpler matches from the library, without AI.'}</p>}
 <p dir="auto">{message||(rows.length?(he?'ההתאמה הכי קרובה שמצאתי 🐝':'🐝 My closest match'):(he?'לא מצאתי התאמה. מה הלחש אמור לעשות?':'No close match. Can you describe what should happen to the target?'))}</p>
 {rows.map(s=><details key={s.id}><summary><strong>{s.name}</strong><small className="beeFacts">{level(s.level)} · {s.school}{s.modified?' · DM modified':''}</small><small className="beeReason" dir="auto">{reasons?.[ids.indexOf(s.id)]||s.summary||s.description?.slice(0,160)}</small></summary>
 <small>{s.school} · {bookNames[s.source]||s.source} · {s.castingTime} · {s.range} · {s.duration}{s.concentration?' · Concentration':''}</small>
 <p>{s.description||s.summary||'See source for details.'}</p>
 <button onClick={()=>{panel.current?.close();star(s)}}>Manage in spellbook</button></details>)}</article>
 })}</section></dialog></>
}
