// The same face axes as the TV renderer. Only the TV chooses the final face;
// the seed affects spin and position, not the value of a single die.
import { Body, CAMERA, Light, type Basis } from './body'

type Vec=[number,number,number]
type Face={normal:Vec,u:Vec,v:Vec}
const x:Vec=[1,0,0],y:Vec=[0,1,0],z:Vec=[0,0,1]
const inv=([a,b,c]:Vec):Vec=>[-a,-b,-c]
const faces:Face[]=[
  {normal:z,u:x,v:y},{normal:y,u:x,v:inv(z)},{normal:x,u:inv(z),v:y},
  {normal:inv(x),u:z,v:y},{normal:inv(y),u:x,v:z},{normal:inv(z),u:inv(x),v:y},
]
const values=[1,2,3,4,5,6]
const patterns=[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]]
const half=Math.PI*.5
const spinX=(v:Vec,a:number):Vec=>[v[0],v[1]*Math.cos(a)-v[2]*Math.sin(a),v[1]*Math.sin(a)+v[2]*Math.cos(a)]
const spinY=(v:Vec,a:number):Vec=>[v[0]*Math.cos(a)+v[2]*Math.sin(a),v[1],v[2]*Math.cos(a)-v[0]*Math.sin(a)]
const spinZ=(v:Vec,a:number):Vec=>[v[0]*Math.cos(a)-v[1]*Math.sin(a),v[0]*Math.sin(a)+v[1]*Math.cos(a),v[2]]
const setX=[0,half,0,0,-half,Math.PI],setY=[0,0,-half,half,0,0]
// The near face of the body is as large as the given side, so the dice keep their size.
const NEAR=(CAMERA-.5)/CAMERA
const table=new Body(Light.TABLE), room=new Body(Light.ROOM)

/** A die's orientation on the page, whose y points down. [tilt] is the camera's and comes last, so dice on one
 * surface share it; [turn] is then about the surface's normal. */
export type Pose={pitch:number;yaw:number;turn:number;tilt?:number}

export function vary(seed:number,i:number){
  let x = Math.imul((seed|0) ^ Math.imul(i+1, 0x9e3779b9), 0x7feb352d)
  x = Math.imul(x ^ x>>>16,0x846ca68b)
  return ((x ^ x>>>16)>>>0)/4294967296
}

/** Upright on the ground, [heading] about its own vertical axis, under a camera tilted by [tilt] from above (TvPose.stand). */
export function standing(tilt:number,heading:number):Pose{
  const yaw=Math.asin(Math.sin(heading)*Math.cos(tilt))
  // The page's y points down: the pitch and the turn change sign against the TV's.
  return {yaw,pitch:-Math.asin(Math.sin(tilt)/Math.cos(yaw)),turn:-Math.atan2(Math.sin(heading)*Math.sin(tilt),Math.cos(heading))}
}

const orient=(value:number,p:Pose)=>(v:Vec)=>spinX(spinZ(spinY(spinX(spinY(spinX(v,setX[value-1]),setY[value-1]),p.pitch),p.yaw),p.turn),p.tilt??0)
// The body works with y up.
const basis=(turn:(v:Vec)=>Vec):Basis=>{
  const a=[turn(x),turn(y),turn(z)]
  return {x:a.map(v=>v[0]),y:a.map(v=>-v[1]),z:a.map(v=>v[2])}
}

/** How far a die reaches below (or above) its centre, as a share of [side]. */
export function reach(value:number,p:Pose,below:boolean){
  return room.reach(basis(orient(value,p)),below)*NEAR
}

function pip(c:CanvasRenderingContext2D,light:number) {
  c.beginPath();c.arc(0,.026,.15,0,Math.PI*2);c.fillStyle='rgba(255,255,255,.55)';c.fill()
  c.beginPath();c.arc(0,0,.144,0,Math.PI*2)
  const p=c.createRadialGradient(.07,.07,0,.015,.015,.154)
  p.addColorStop(0,light>.74?'#454034':'#2e2a25')
  p.addColorStop(.74,'#18120e');p.addColorStop(1,'#080703')
  c.fillStyle=p;c.fill()
}

/** The solid body and the pips of the faces that look at the camera, centred on the origin. */
function die(c:CanvasRenderingContext2D,value:number,side:number,p:Pose,body:Body,light:Light,fine:boolean){
  const turn=orient(value,p), edge=side*NEAR, m=c.getTransform()
  body.draw(c,basis(turn),edge,Math.hypot(m.a,m.b),fine)
  faces.forEach((f,i)=>{
    const n=turn(f.normal)
    if(n[2]<.1)return
    const u=turn(f.u),v=turn(f.v)
    const lit=light.tone(light.x*n[0]-light.y*n[1]+light.z*n[2])/255
    for(const dot of patterns[i]){
      const a=(dot%3-1)*.605,b=(Math.floor(dot/3)-1)*.59
      // The pip's centre in perspective; its shape follows the face around it.
      const q=[0,1,2].map(k=>(n[k]+u[k]*a+v[k]*b)*.5), s=edge*CAMERA/(CAMERA-q[2])*.5
      c.save()
      c.transform(u[0]*s,u[1]*s,v[0]*s,v[1]*s,q[0]*s*2,q[1]*s*2)
      pip(c,lit)
      c.restore()
    }
  })
}

/** A die on the felt, seen from above, with its shadow and the gold glow of a held die. */
export function renderCube(c:CanvasRenderingContext2D,value:number,cx:number,cy:number,side:number,
  pose:Pose, lift:number, highlighted:boolean) {
  if(!values.includes(value)||side<=.2)return
  c.save()
  c.translate(cx,cy)
  c.save()
  const k=side*.5
  c.scale(k,k)
  c.translate(.1+.22*lift,.19+.42*lift)
  c.rotate(pose.turn)
  c.scale(1.05+lift*.38,1.08+lift*.33)
  const sh=c.createRadialGradient(0,.15,.4,0,.15,1.7)
  sh.addColorStop(0,'rgba(22,0,4,.72)');sh.addColorStop(1,'rgba(22,0,4,0)')
  c.fillStyle=sh;c.fillRect(-1.85,-1.85,3.7,3.9)
  c.restore()
  if(highlighted){
    c.save()
    c.scale(k,k)
    const glow=c.createRadialGradient(0,0,.55,0,0,1.53)
    glow.addColorStop(0,'#ffd679a6');glow.addColorStop(1,'#ffb53b00')
    c.fillStyle=glow;c.fillRect(-1.6,-1.6,3.2,3.2)
    c.restore()
  }
  die(c,value,side,pose,table,Light.TABLE,false)
  c.restore()
}

/** A die standing in the room, lit from the front; the caller lays its shadow. */
export function standCube(c:CanvasRenderingContext2D,value:number,cx:number,cy:number,side:number,p:Pose,fine:boolean){
  if(!values.includes(value)||side<=.2)return
  c.save()
  c.translate(cx,cy)
  die(c,value,side,p,room,Light.ROOM,fine)
  c.restore()
}
