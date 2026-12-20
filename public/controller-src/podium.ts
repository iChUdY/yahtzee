import { renderCube, vary } from './cube'
import { clamp, ease, MARK, mark } from './mark'
import { face } from './medal'
import { el, type View } from './model'

// The table's resting pose on the TV; all but the winners lean away.
const PITCH=-.32, YAW=.12, TURN=.07
// Half of a resting die's height over its edge length.
const REACH=.66
const SIZE=[1,.84,.75,.68], FACE=[.66,.56,.52,.48]
// Shadow room under the dice and the space between a die and its player.
const FOOT=10, GAP=5, SHADOW=.46
const SPARK_MS=1500

/** Big dice with the place as pips, in podium order 2–1–3–4, with the players' faces on top. */
export class Podium {
  readonly element=el('div','podium')
  private canvas=el('canvas')
  private above=0
  private age=-1
  private columns:{rank:number;land:number;lean:number;glow?:HTMLElement;face:HTMLElement}[]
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
      return {rank,land,lean:rank===1?0:slot?1:-1,glow,face:top}
    })
    this.element.append(this.canvas,...this.columns.map(c=>c.face))
    this.observer.observe(this.element)
  }
  stop(){this.observer.disconnect()}
  private size(){
    const w=this.element.clientWidth
    // The winner's die: as large as the column, the screen and the cards below allow.
    const side=Math.min(w/this.columns.length*.76,104,innerHeight*(innerWidth>innerHeight?.2:.145))
    return {w,h:Math.round(side*(2*REACH+FACE[0])+FOOT+GAP+4),side}
  }
  private place(i:number) {
    const {w,h,side}=this.size(), c=this.columns[i], s=side*SIZE[c.rank-1]
    return {x:w*(i+.5)/this.columns.length,y:h-FOOT-s*REACH,s}
  }
  private layout(){
    const {w,h,side}=this.size()
    if(w<1)return
    this.element.style.height=h+'px'
    // The dice fall from the top of the screen and their shadows reach under the cards.
    this.above=Math.max(0,Math.ceil(this.element.getBoundingClientRect().top))
    const scale=Math.min(2.5,devicePixelRatio||1), tall=this.above+h+Math.ceil(side*SHADOW)
    this.canvas.style.top=-this.above+'px'
    this.canvas.style.height=tall+'px'
    this.canvas.width=Math.round(w*scale);this.canvas.height=Math.round(tall*scale)
    this.canvas.getContext('2d')?.setTransform(scale,0,0,scale,0,this.above*scale)
    this.columns.forEach((c,i)=>{
      const {x,y,s}=this.place(i), photo=side*FACE[c.rank-1]
      c.face.style.setProperty('--size',photo+'px')
      c.face.style.left=x+'px'
      c.face.style.top=y-s*REACH-GAP-photo/2+'px'
      if(c.glow){c.glow.style.left=x+'px';c.glow.style.top=y-s*.2+'px';c.glow.style.width=c.glow.style.height=s*3.2+'px'}
    })
    this.draw(this.age)
  }
  draw(age:number) {
    this.age=age
    const c=this.canvas.getContext('2d')
    if(!c||!this.canvas.width)return
    const {w,h,side}=this.size()
    c.clearRect(0,-this.above,w,this.above+h+side)
    this.columns.forEach((column,i)=>{
      const since=age-column.land
      if(since<-MARK.FALL)return
      const {x,y,s}=this.place(i)
      const fall=clamp((since+MARK.FALL)/MARK.FALL), spin=1-ease(fall), b=clamp(since/240)
      const height=(1-fall*fall)*(this.above+y+s)+Math.sin(b*Math.PI)*s*.09*(1-b)
      renderCube(c,column.rank,x,y-height,s,PITCH+spin*Math.PI*2,YAW*column.lean+spin*.9,TURN*column.lean+spin*1.2,Math.min(1,height/s),false)
      if(column.rank===1)this.sparks(c,x,y-s*.5,s,since)
    })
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
