// Which squares an area of effect covers, seen from above. Lengths are in squares, and a square is numbered by
// its top-left corner, so square 3,2 reaches from 3 to 4 and from 2 to 3.
import {areaShapes} from './metadata.mjs'

/** @typedef {{x:number,y:number}} Point */
/** @typedef {{shape:string,size:number,width:number,aim:'point'|'direction'|'self'}} Area `size` and `width` in feet. */
export const mapShapes=['Sphere','Cylinder','Radius','Emanation','Cone','Cube','Line']
/** Which way a spell is placed: at a point, away from the caster, or around the caster. */
export const aimOf=(shape,range='')=>shape==='Emanation'?'self':shape==='Cone'||shape==='Line'||shape==='Cube'&&/^self/i.test(range)?'direction':/^self/i.test(range)&&shape!=='Cube'?'self':'point'
/* The record's area is the reach of the spell or of its light, not what the damage covers. */
const own={'call-lightning':['Sphere',5],'flaming-sphere':['Sphere',5],'aganazzars-scorcher':['Line',30],'crown-of-stars':0,'flame-blade':0,'produce-flame':0,'starry-wisp':0,'immolation':0}
/** The area a spell's record or text gives, or undefined. @returns {Area|undefined} */
export function areaOf(s){
 if(s.source!=='Homebrew'&&!s.modified&&s.id in own){
  const o=own[s.id]
  return o?{shape:o[0],size:o[1],width:o[0]==='Line'?5:o[1],aim:aimOf(o[0],s.range)}:undefined
 }
 const found=areaShapes(s).map(n=>n==='Square'?'Cube':n).filter(n=>mapShapes.includes(n))
 // A 60-foot-long, 5-foot-wide Line is often written only in the text.
 const text=(s.areaOfEffect||'')+' . '+(s.description||'')
 const shape=found[0]||(/\bline\b[^.]*\bfeet long|\bfeet long[^.]*\bline\b/i.test(text)?'Line':undefined)
 if(!shape)return undefined
 const word=shape==='Cube'?'(?:cube|square)':shape
 const size=text.match(new RegExp('(\\d+)[- ](?:foot|feet)(?:[- ](?:radius|long|wide|high|tall|square))*[ ,-]*(?:\\d+-foot-high )?'+word,'i'))||(shape==='Line'?text.match(/(\d+) feet long|(\d+)-foot-long/i):text.match(/(\d+)[- ]f(?:oo|ee)t[- ]radius/i))
 const feet=Number(size?.[1]||size?.[2])
 if(!feet)return undefined
 const width=shape==='Line'?Number((text.match(/(\d+)[- ]f(?:oo|ee)t[- ]wide/i)||text.match(/\d+ feet by (\d+) feet/i))?.[1])||5:feet
 return {shape,size:feet,width,aim:aimOf(shape,s.range)}
}

const middle=(/** @type {Point} */c)=>({x:c.x+0.5,y:c.y+0.5})
/** Direction from the caster to a point, in degrees. 0 is right and 90 is down. */
export const angleTo=(caster,point)=>{const c=middle(caster);return (Math.atan2(point.y-c.y,point.x-c.x)*180/Math.PI+360)%360}
/** Where an area that leaves the caster begins: on the edge of the caster's square. */
export function edge(caster,angle){
 const c=middle(caster),a=angle*Math.PI/180,x=Math.cos(a),y=Math.sin(a),k=0.5/Math.max(Math.abs(x),Math.abs(y))
 return {x:c.x+x*k,y:c.y+y*k}
}
/**
 * A test for one point. `scale` is how many feet a square stands for.
 * @param {Area} area @param {{caster:Point,point:Point,angle:number,scale?:number}} at
 * @returns {(x:number,y:number)=>boolean}
 */
export function inside(area,{caster,point,angle,scale=5}){
 const size=area.size/scale,width=area.width/scale,tiny=1e-9
 if(area.aim==='self'){
  // "Within 10 feet of you" grows from every side of the caster's space.
  return (x,y)=>Math.hypot(Math.max(caster.x-x,0,x-caster.x-1),Math.max(caster.y-y,0,y-caster.y-1))<=size+tiny
 }
 if(area.aim!=='direction'){
  const o=point
  if(area.shape==='Cube')return (x,y)=>Math.abs(x-o.x)<=size/2+tiny&&Math.abs(y-o.y)<=size/2+tiny
  return (x,y)=>Math.hypot(x-o.x,y-o.y)<=size+tiny
 }
 const o=edge(caster,angle),a=angle*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a)
 return (x,y)=>{
  const along=(x-o.x)*cos+(y-o.y)*sin,across=Math.abs((y-o.y)*cos-(x-o.x)*sin)
  if(along<-tiny||along>size+tiny)return false
  // A Cone is as wide as it is far from its origin.
  return across<=(area.shape==='Cone'?along/2:area.shape==='Line'?width/2:size/2)+tiny
 }
}
const STEPS=10
/** How much of a square is covered, from 0 to 1. */
export function covered(test,x,y){
 let n=0
 for(let i=0;i<STEPS;i++)for(let j=0;j<STEPS;j++)if(test(x+(i+0.5)/STEPS,y+(j+0.5)/STEPS))n++
 return n/STEPS/STEPS
}
/** @typedef {'half'|'any'} Rule */
export const affects=(test,cell,rule='half')=>{const c=covered(test,cell.x,cell.y);return rule==='any'?c>0:c>=0.5}
/** Every covered square, as "x,y". */
export function squares(test,columns,rows,rule='half'){
 const out=new Set()
 for(let y=0;y<rows;y++)for(let x=0;x<columns;x++)if(affects(test,{x,y},rule))out.add(x+','+y)
 return out
}
/** Where an area at a point can sit: on a corner between squares, or on a square for a small odd cube. */
export function snap(area,x,y,scale=5){
 const mid=area.shape==='Cube'&&Math.round(area.size/scale)%2===1
 return mid?{x:Math.floor(x)+0.5,y:Math.floor(y)+0.5}:{x:Math.round(x),y:Math.round(y)}
}
/** Feet from the caster to a point, counting a diagonal step as one square. */
export const reach=(caster,point,scale=5)=>Math.floor(Math.max(Math.abs(point.x-caster.x-0.5),Math.abs(point.y-caster.y-0.5)))*scale
/** Feet per square, so that the area fits the map. */
export function mapScale(area,squaresAcross){
 const need=area?(['Cone','Line','Cube'].includes(area.shape)?area.size:area.size*2)+10:0
 return [5,10,20,50,100].find(n=>need/n<=squaresAcross)||100
}
