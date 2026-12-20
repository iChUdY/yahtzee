import type { Link } from '@yahtzee/controller/bridge'
import { cupImage } from './art'
import { el, lowMotion } from './model'
import { play, silence } from './sound'
import { t } from './text'

const SAMPLE_MS=56
const axis=(n:number)=>Math.round(Math.max(-1,Math.min(1,n))*100)/100

type Grip={id:number; turn:string; startX:number; startY:number; lastX:number; lastY:number; at:number; sample:number; sound:number
  x:number; y:number; q:number; timer:number
  began:number; radius:number; travel:number; dx:number; dy:number; reversed:boolean }
export class Cup {
  readonly button=el('button','cup')
  private icon=cupImage()
  private count=el('span','count')
  private title=el('span','cup-title')
  private grip?:Grip
  private remote?:number
  private reset=0
  private blockClickUntil=0
  constructor(readonly link:Link, private allowed:()=>string|null, private toss:()=>void, private hint:(gripped:boolean)=>void) {
    const b=this.button
    b.type='button'
    b.append(this.icon,this.title,this.count)
    b.addEventListener('pointerdown', e=>{
      if(!e.isTrusted||this.grip||e.button!==0||!e.isPrimary)return
      const turn=this.allowed()
      if(!turn)return
      e.preventDefault()
      this.grip={id:e.pointerId,turn,startX:e.clientX,startY:e.clientY,lastX:e.clientX,lastY:e.clientY,
        at:performance.now(),sample:-Infinity,sound:-Infinity,began:performance.now(),
        radius:0,travel:0,dx:0,dy:0,reversed:false,x:0,y:0,q:0,timer:0}
      b.setPointerCapture(e.pointerId)
      b.classList.add('gripped')
      play('cup_pick')
      this.hint(true)
      this.wobble(4,-4)
    })
    b.addEventListener('pointermove',e=>{
      const g=this.grip
      if(!g||g.id!==e.pointerId)return
      if(this.allowed()!==g.turn)return this.abort()
      const now=performance.now()
      const dx=e.clientX-g.lastX, dy=e.clientY-g.lastY
      const moved=Math.hypot(dx,dy)
      g.radius=Math.max(g.radius,Math.hypot(e.clientX-g.startX,e.clientY-g.startY))
      // CSS pixels, independent of pixel density. Accumulate real strokes, not
      // pointer noise. A one-way drag off the cup isn't a shake.
      if(g.radius<=10||moved<5)return
      if(dx*g.dx+dy*g.dy<-.25*moved*Math.hypot(g.dx,g.dy))g.reversed=true
      g.travel+=moved;g.dx=dx;g.dy=dy
      const energy=Math.min(1,moved/Math.max(4,now-g.at)*.85)
      g.lastX=e.clientX;g.lastY=e.clientY;g.at=now
      // TV and phone use the same normalized pose. Speed is only for the rattle;
      // even a slow change of direction must move the cup.
      g.x=axis((e.clientX-g.startX)*.53/18)
      g.y=axis((e.clientY-g.startY)*.45/11)
      g.q=Math.max(.01,Math.round(energy*100)/100)
      this.wobble(g.x*18,g.y*11)
      const delay=SAMPLE_MS-(now-g.sample)
      if(delay<=0)this.preview(g)
      else if(!g.timer)g.timer=window.setTimeout(()=>this.preview(g),delay)
      if(energy>=.045&&now-g.sound>=212){play('cup_rattle',.53+energy*.47);g.sound=now}
    })
    b.addEventListener('pointerup',e=>{
      const g=this.grip
      if(e.pointerId!==g?.id)return
      const now=performance.now()
      const tap=now-g.began<=450&&g.radius<=10&&Math.hypot(e.clientX-g.startX,e.clientY-g.startY)<=10
      const shook=g.reversed&&g.travel>=27&&now-g.at<=550
      const valid=e.isTrusted&&this.allowed()===g.turn&&(tap||shook)
      this.end(!valid)
      if(valid)this.toss()
    })
    for(const ev of ['pointercancel','lostpointercapture'] as const)b.addEventListener(ev,e=>{
      if(e.pointerId===this.grip?.id)this.abort()
    })
    // Keyboard, switch control and VoiceOver synthesize a click with no pointer gesture.
    b.addEventListener('click',e=>{
      if(e.detail===0 && e.isTrusted && !this.grip && performance.now()>this.blockClickUntil && this.allowed())this.toss()
    })
    b.addEventListener('keydown',e=>{if(e.repeat)e.preventDefault()})
  }
  // Only the latest position survives a burst. No queued gesture is a throw.
  private preview(g:Grip){
    clearTimeout(g.timer)
    g.timer=0
    if(this.grip!==g||this.allowed()!==g.turn)return
    g.sample=performance.now()
    this.link.sample({op:'shake',t:g.turn,q:g.q,x:g.x,y:g.y})
  }
  private wobble(dx:number,dy:number){
    if(lowMotion.matches)return
    const clamp=(n:number,time:number)=>Math.min(time,Math.max(-time,n))
    this.icon.style.transform='translate('+clamp(dx,18)+'px,'+clamp(dy,11)+'px) rotate('+(-18+clamp(dx*2,36))+'deg)'
  }
  private end(cancel:boolean) {
    const g=this.grip
    if(!g)return
    this.grip=undefined
    clearTimeout(g.timer)
    this.blockClickUntil=performance.now()+240
    if(this.button.hasPointerCapture(g.id))this.button.releasePointerCapture(g.id)
    if(cancel)this.link.cancel({op:'shake',t:g.turn})
    this.button.classList.remove('gripped')
    this.icon.style.removeProperty('transform')
    this.hint(false)
    silence('cup_rattle')
  }
  abort() {
    this.end(true)
    this.remote=undefined
    clearTimeout(this.reset)
    this.icon.style.removeProperty('transform')
  }
  update(rolls:number,can:boolean,shake?:{q:number;id:number}) {
    if(this.grip && this.allowed()!==this.grip.turn)this.abort()
    this.button.disabled=!can
    this.count.textContent='×'+Math.max(0,3-rolls)
    this.title.textContent=t('roll')
    this.button.setAttribute('aria-label',t('roll')+' · '+t('left')+': '+Math.max(0,3-rolls))
    if(!can && shake && shake.id!==this.remote) {
      this.remote=shake.id
      this.wobble((shake.id%2===0?1:-1)*shake.q*20, -8*shake.q)
      clearTimeout(this.reset)
      this.reset=window.setTimeout(()=>{if(!this.grip)this.icon.style.removeProperty('transform')},140)
    }
  }
}
