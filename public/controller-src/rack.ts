import { renderCube, vary } from './cube'
import { el, button, lowMotion, type View, type Roll } from './model'
import { play, audioEpoch } from './sound'
import { t } from './text'

const clamp=(f:number)=>Math.max(0,Math.min(1,f))
const ease=(f:number)=>1-(1-clamp(f))**3
const PI=Math.PI
const slots=[0,1,2,3,4]
// The camera's tilt over the felt, the mean of the former per-die tilts.
const TILT=.16

export class Rack {
  readonly element=el('section','rack')
  private canvas=el('canvas','dice-paint')
  private targets:HTMLButtonElement[]
  private page?:View
  private motion?:{roll:Roll;start:number;impact:boolean;settle:boolean;voice:boolean;audioEpoch:number}
  private flips=slots.map(()=>-Infinity)
  private seed=9313
  private raf=0
  private live=false
  private observer:ResizeObserver
  constructor(hold:(index:number)=>void) {
    this.canvas.setAttribute('aria-hidden','true')
    this.targets=slots.map(i=>{
      const b=button('die','',()=>hold(i))
      b.dataset.die=String(i)
      b.style.setProperty('--pos',String(i))
      return b
    })
    for(const i of slots){
      const well=el('span','well')
      well.style.setProperty('--pos',String(i))
      this.element.append(well)
    }
    this.element.append(this.canvas,...this.targets)
    this.observer=new ResizeObserver(()=>this.redraw())
    this.observer.observe(this.element)
    lowMotion.addEventListener('change',()=>this.redraw())
  }

  update(v:View, canHold:boolean, live:boolean){
    const was=this.page
    this.live=true
    this.element.setAttribute('aria-label',t('dice'))
    const roll=v.roll
    if(roll && (!this.motion||roll.id!==this.motion.roll.id)){
      const late=!live||roll.age>=180
      this.motion={roll,start:performance.now()-Math.max(0,roll.age),impact:false,settle:false,voice:!late&&play('dice_throw'),audioEpoch:audioEpoch()}
      this.seed=roll.seed
      this.flips.fill(-Infinity)
    } else if(!roll){
      this.motion=undefined
      if(!was||!live||v.a!==was.a||v.rolls!==was.rolls)this.flips.fill(-Infinity)
    }
    if(!live && this.motion)this.motion.voice=false
    this.page=v
    this.targets.forEach((b,i)=>{
      const held=v.held[i], value=v.dice[i]
      b.setAttribute('aria-label',t('die')+' '+(i+1)+': '+value+(canHold?' · '+t(held?'holding':'hold'):''))
      b.setAttribute('aria-pressed',String(held))
      b.hidden=!value||!!roll&&!roll.held[i]
      b.disabled=!canHold
      b.classList.toggle('held',held)
      if(!roll&&live&&was&&!was.roll&&was.a===v.a&&v.rolls===was.rolls&&was.held[i]!==held){
        this.flips[i]=performance.now()
        play(held?'hold':'release')
      }
    })
    this.redraw()
  }
  stop(){
    this.live=false
    cancelAnimationFrame(this.raf)
    this.motion=undefined
    this.page=undefined
    this.flips.fill(-Infinity)
  }
  private redraw=()=>{
    cancelAnimationFrame(this.raf)
    if(!this.live||!this.page||!this.element.isConnected)return
    const {clientWidth:w,clientHeight:h}=this.element
    const ctx=this.canvas.getContext('2d')
    if(!ctx||w<1||h<1)return
    const scale=Math.min(2.5,devicePixelRatio||1)
    if(this.canvas.width!==Math.round(w*scale)||this.canvas.height!==Math.round(h*scale)) {
      this.canvas.width=Math.round(w*scale)
      this.canvas.height=Math.round(h*scale)
    }
    ctx.setTransform(scale,0,0,scale,0,0)
    ctx.clearRect(0,0,w,h)
    const now=performance.now(), motion=this.motion
    const progress=motion?clamp((now-motion.start)/Math.max(1,motion.roll.ms)):1
    if(motion?.voice&&motion.audioEpoch===audioEpoch()){
      if(progress>=.24&&!motion.impact){
        motion.impact=true
        if(progress<.38)play('dice_impact')
      }
      if(progress>=.68&&!motion.settle){
        motion.settle=true
        if(progress<.83)play('dice_settle')
      }
    }
    let moving=progress<1
    const height=Math.min(w*.131,h*.343,65)
    const roll=motion?.roll
    for(const i of slots){
      const value=roll?.to[i]??this.page.dice[i]
      const held=roll?.held[i]??this.page.held[i]
      if(!value)continue
      const rand=(n:number)=>vary(this.seed,8*i+n)
      const holdTime=lowMotion.matches?1:clamp((now-this.flips[i])/185)
      if(holdTime<1)moving=true
      const lock=held?ease(holdTime):1-ease(holdTime)
      const p=lowMotion.matches||!motion||held?1:clamp((progress-rand(0)*.06)/(.88+rand(1)*.059))
      const remainder=(1-p)**2
      const inFlight=Math.sin(p*PI)
      // Three diminishing ballistic arcs. Local seed governs pose only; pip values
      // come unchanged from the signed station projection, including the held row.
      const hop= p<.26? Math.sin(p*PI/.26) : p<.68? .6*Math.sin((p-.26)*PI/.42) : .22*Math.sin((p-.68)*PI/.32)
      const landingX=w*(i+.5)/5
      const landingY=h*(.254+(rand(2)-.5)*.045+lock*.469)
      const cx=landingX+(w*.79-landingX)*(1-ease(p*1.67))+Math.sin(p*PI*3)*remainder*w*.07*(rand(3)-.5)
      const cy=landingY+(h*.83-landingY)*(1-ease(p*1.55))+h*.27*inFlight-hop*h*.28-h*.05*Math.sin(holdTime*PI)
      const size=height*(1+hop*.12)*(.62+.38*ease(p*4))
      // One camera over the felt: the dice tumble in flight, then lie flat, turned only about the felt's normal.
      const pitch=remainder*PI*3.4
      const yaw=(i%2?1:-1)*remainder*PI*3.6
      const turn=(rand(6)-.5)*(.96-lock*.32)+remainder*PI*(rand(7)*3-1.5)
      renderCube(ctx,value,cx,cy,size,{pitch,yaw,turn,tilt:TILT},hop,held)
    }
    if(moving)this.raf=requestAnimationFrame(this.redraw)
  }
}
