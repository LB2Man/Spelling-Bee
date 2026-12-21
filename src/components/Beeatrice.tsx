import {useRef,useState} from 'react'
import type {Spell,Book} from '../types'
import {find} from '../utils/finder.mjs'
import './beeatrice.css'

type Turn={question:string,ids:string[],note:string,he:boolean}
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
 const [useAI,allow]=useState(false)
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
   let ai
   if(useAI)try{
     const r=await fetch('/api/beeatrice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question}),signal:AbortSignal.timeout(12000)})
     if(r.ok){const data=await r.json(); if(Array.isArray(data?.terms)&&data.terms.every((t:unknown)=>typeof t==='string'))ai=data}
   }catch{}
   const result=find(spells,question,ai,max,caster,skip&&book?book.spells:[],focus)
   const he=/[א-ת]/.test(question)
   const note=[result.intent,ai?'Gemini':useAI?'Gemini unavailable · Local':'Local',result.caster||'All classes','≤ '+result.cap,result.noFocus?'No concentration':''].filter(Boolean).join(' · ')
   save([{question,ids:result.hits,note,he},...turns].slice(0,8))
   edit('');allow(false);wait(false)
   requestAnimationFrame(()=>panel.current?.querySelector('article')?.scrollIntoView({block:'nearest'}))
 }
 return <>
 <button className="beeLaunch" onClick={()=>panel.current?.showModal()}>🐝 Ask Beeatrice</button>
 <dialog className="beeChat" ref={panel} aria-label="Beeatrice">
 <header><strong>🐝 Beeatrice</strong><button disabled={busy} onClick={()=>save([])}>Clear history</button><button aria-label="Close Beeatrice" onClick={()=>panel.current?.close()}>✕</button></header>
 <p>Bzzzt! What do you want your spell to do? Try “I want a big boom” or “Push everyone away from me.”</p>
 <form onSubmit={e=>{e.preventDefault();void ask()}}>
 <textarea dir="auto" disabled={busy} maxLength={600} value={q} onChange={e=>edit(e.target.value)} placeholder="I’m a level 5 Wizard. Help me escape without concentration."/>
 <div><select aria-label="Class" value={caster} onChange={e=>choose(e.target.value)}><option value="">Detect class</option>{[...new Set(spells.flatMap(s=>s.classes))].sort().map(c=><option key={c}>{c}</option>)}</select>
 <select aria-label="Highest spell level" value={max} onChange={e=>limit(+e.target.value)}>{Array.from({length:10},(_,i)=><option key={i} value={i}>{i?'Up to spell level '+i:'Cantrips only'}</option>)}</select></div>
 <label><input type="checkbox" checked={focus} onChange={()=>toggle(!focus)}/> No concentration</label>
 {book&&<label><input type="checkbox" checked={skip} onChange={()=>hide(!skip)}/> Skip spells in {book.name}</label>}
 <label><input type="checkbox" checked={useAI} onChange={()=>allow(!useAI)}/> Use Gemini for this search</label>
 <small>{useAI?'Only your question goes to Google. Free-tier prompts may be used to improve Google products.':'Local search · Last 8 searches saved on this device.'}</small>
 <button disabled={failed||busy||!q.trim()}>{failed?'Reload to check DM rules':busy?'Searching…':'Find spells →'}</button>
 </form>
 <section aria-live="polite">{turns.map(({question,ids,note,he},i)=>{
 const rows=spells.filter(s=>ids.includes(s.id)).sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id))
 return <article key={i+question}><b dir="auto">{question}</b><small>{note}</small>
 <p dir="auto">{rows.length?(he?'ההתאמה הכי קרובה שמצאתי 🐝':'🐝 My closest match'):(he?'לא מצאתי התאמה. מה הלחש אמור לעשות?':'No close match. Try describing the effect another way or enable Gemini for a more unusual request.')}</p>
 {rows.map(s=><details key={s.id}><summary>{s.name} · {s.level||'Cantrip'} {s.modified?'· DM modified':''}{s.summary&&<small>{s.summary}</small>}</summary>
 <small>{s.school} · {s.castingTime} · {s.range} · {s.duration}{s.concentration?' · Concentration':''}</small>
 <p>{s.description||s.summary||'See source for details.'}</p>
 <button onClick={()=>{panel.current?.close();star(s)}}>Manage in spellbook</button></details>)}</article>
 })}</section></dialog></>
}
