import { reach, standCube, standing, vary, type Pose } from './cube'
import { clamp, ease, MARK, mark } from './mark'
import { face } from './medal'
import { el, type View } from './model'

// As on the TV (TvPodium): the camera looks from a little above, so the tops show; the winners face the room,
// the others turn away from the middle.
const TILT=.32, HEADING=.42
const SIZE=[1,.84,.75,.68], FACE=[.66,.56,.52,.48]
// Shadow room under the dice and the space between a die and its player.
const FOOT=10, GAP=5, SHADOW=.46
// The shadow on the ground: a radial gradient squeezed into an ellipse (TvDice).
const DARK=[[0,'rgba(8,4,9,.7)'],[.6,'rgba(11,3,5,.5)'],[1,'rgba(11,3,5,0)']] as const
const SPARK_MS=1500
// The card's gold frame: its border and the inner line (folio.css).
const FRAME=5
// Landscape (finale.css): the page's edges, the frame, two gaps and one row of buttons around the title and the podium.
const landscape=matchMedia('(orientation:landscape) and (min-width:480px)'), AROUND=106

/** Big dice with the place as pips, in podium order 2–1–3–4, with the players' faces on top. */
export class Podium {
  readonly element=el('div','podium')
  private canvas=el('canvas')
  private above=0
  private aside=0
  private page=0
  private room={w:0,h:0,side:0}
  private age=-1
  private columns:{rank:number;land:number;pose:Pose;below:number;above:number;glow?:HTMLElement;face:HTMLElement}[]
  private observer=new ResizeObserver(()=>this.layout())
  constructor(v:View, order:number[]) {
    const fin=v.fin!, n=order.length
    const places=n===1?[0]:n===2?[1,0]:[1,0,2,3].slice(0,n)
    this.element.setAttribute('aria-hidden','true')
    this.columns=places.map((place,slot)=>{
      const seat=order[place], rank=fin.rank[seat]
      const land=MARK.WIN-(n>1?MARK.DROP_SPAN*place/(n-1):0)
      const glow=rank===1?mark(el('span','podium-glow'),land):undefined
      const top=mark(face(v.seats[seat]),land)
      top.classList.add('perch')
      top.classList.toggle('winner',rank===1)
      if(glow)this.element.append(glow)
      const pose=standing(TILT,rank===1?0:slot?HEADING:-HEADING)
      return {rank,land,pose,below:reach(rank,pose,true),above:reach(rank,pose,false),glow,face:top}
    })
    this.element.append(this.canvas,...this.columns.map(c=>c.face))
    this.observer.observe(this.element)
    this.observer.observe(document.documentElement)
  }
  stop(){this.observer.disconnect()}
  /** The winner's die: as large as the column and the screen allow with the cards below it, in landscape the buttons. */
  private measure(){
    const w=this.element.clientWidth, feet=FOOT+GAP+4
    // The tallest column: its die and the face on top, as shares of the winner's side.
    const high=Math.max(...this.columns.map(c=>SIZE[c.rank-1]*(c.below+c.above)+FACE[c.rank-1]))
    const title=(this.element.previousElementSibling as HTMLElement).offsetHeight
    const tall=landscape.matches?Math.max(42,(innerHeight-AROUND-title-feet)/high):innerHeight*.145
    const side=Math.min(w/this.columns.length*.76,104,tall)
    this.room={w,h:Math.floor(side*high+feet),side}
  }
  private place(i:number) {
    const {w,h,side}=this.room, c=this.columns[i], s=side*SIZE[c.rank-1]
    return {x:w*(i+.5)/this.columns.length,y:h-FOOT-s*c.below,s}
  }
  private layout(){
    this.measure()
    const {w,h,side}=this.room
    if(w<1)return
    this.element.style.height=h+'px'
    // As wide as the page: the dice fall from the top of the screen, sparks fly aside, shadows reach under the cards.
    const box=this.element.getBoundingClientRect(), card=this.element.parentElement!.getBoundingClientRect()
    this.above=Math.max(0,Math.ceil(box.top))
    this.aside=box.left
    this.page=this.element.closest('.folio')!.clientWidth
    const scale=Math.min(2.5,devicePixelRatio||1), tall=this.above+h+Math.ceil(side*SHADOW)
    this.canvas.style.top=-this.above+'px'
    this.canvas.style.left=-this.aside+'px'
    this.canvas.style.width=this.page+'px'
    this.canvas.style.height=tall+'px'
    this.canvas.width=Math.round(this.page*scale);this.canvas.height=Math.round(tall*scale)
    this.canvas.getContext('2d')?.setTransform(scale,0,0,scale,this.aside*scale,this.above*scale)
    const from=card.left+FRAME-box.left, to=card.right-FRAME-box.left
    this.columns.forEach((c,i)=>{
      const {x,y,s}=this.place(i), photo=side*FACE[c.rank-1]
      c.face.style.setProperty('--size',photo+'px')
      c.face.style.left=x+'px'
      c.face.style.top=y-s*c.above-GAP-photo/2+'px'
      if(!c.glow)return
      // The light fades out before the gold frame.
      c.glow.style.left=x+'px'
      c.glow.style.top=y-s*.2+'px'
      c.glow.style.width=2*Math.min(s*1.6,x-from,to-x)+'px'
      c.glow.style.height=s*3.2+'px'
    })
    this.draw(this.age)
  }
  draw(age:number) {
    this.age=age
    const c=this.canvas.getContext('2d')
    const {h,side}=this.room
    if(!c||side<=0)return
    c.clearRect(-this.aside,-this.above,this.page,this.above+h+side)
    this.columns.forEach((column,i)=>{
      const since=age-column.land
      if(since<-MARK.FALL)return
      const {x,y,s}=this.place(i)
      const fall=clamp((since+MARK.FALL)/MARK.FALL), spin=1-ease(fall), b=clamp(since/240)
      const height=(1-fall*fall)*(this.above+y+s)+Math.sin(b*Math.PI)*s*.09*(1-b)
      // The shadow lies on the ground and gathers as the die comes down.
      const near=clamp(1-height/s/1.5), {pitch,yaw,turn}=column.pose
      if(near>0)this.shadow(c,x,h-FOOT-s*.15,s*(1.2-.3*near),s*.3,near*near)
      standCube(c,column.rank,x,y-height,s,{pitch:pitch-spin*Math.PI*2,yaw:yaw+spin*.9,turn:turn-spin*1.2},b>=1)
      if(column.rank===1)this.sparks(c,x,y-s*.5,s,since)
    })
  }
  private shadow(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,alpha:number){
    c.save()
    c.translate(x,y)
    c.scale(w,h)
    const g=c.createRadialGradient(0,0,0,0,0,1)
    for(const [at,color] of DARK)g.addColorStop(at,color)
    c.globalAlpha=alpha
    c.fillStyle=g
    c.beginPath();c.arc(0,0,1,0,Math.PI*2);c.fill()
    c.restore()
  }
  /** Golden sparks from the winning die; a pure function of time like the TV's. */
  private sparks(c:CanvasRenderingContext2D,x:number,y:number,s:number,t:number){
    if(t<0||t>SPARK_MS)return
    const time=t/1000
    for(let i=0;i<34;i++){
      const life=.6+vary(503,i)*.9, k=time/life
      if(k>1)continue
      const angle=Math.PI*(1.08+.84*vary(911,i)), v=s*(1.6+vary(77,i)*2.6)
      c.globalAlpha=1-k
      c.fillStyle=k<.25?'#fff6d8':'#ffd36b'
      c.beginPath()
      c.arc(x+Math.cos(angle)*v*time,y+Math.sin(angle)*v*time+s*3.2*time*time,(1.1+vary(13,i)*1.5)*(1-k*.4),0,Math.PI*2)
      c.fill()
    }
    c.globalAlpha=1
  }
}
