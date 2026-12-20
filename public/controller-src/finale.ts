import { folioButton, type Fire } from './pages'
import { MARK, mark } from './mark'
import { medal } from './medal'
import { menuIcon } from './icons'
import { button, colour, el, lowMotion, type Fin, type View } from './model'
import { Pad } from './pad'
import { Podium } from './podium'
import { play } from './sound'
import { decimal, fill, t } from './text'

/** The finished match for this view; the station keeps the page "play" for older controllers. */
export const endView=(v:View)=>v.podium===true&&!!v.fin

/** Seats from the winner; equal totals keep the seat order. */
const ranking=(fin:Fin)=>fin.rank.map((_,seat)=>seat).sort((a,b)=>fin.rank[a]-fin.rank[b]||a-b)

function reason(fin:Fin,seat:number) {
  const {id,ok,v}=fin.titles[seat]
  if(ok&&fin.rank.length>1)return t(`why.${id}`)
  return fill(`value.${id}`,id==='frugal'||id==='persistent'?decimal(v):id==='luck'||id==='unlucky'?Math.round(v):Math.trunc(v))
}

/**
 * The end of match in portrait, at the TV's own time: scorepad, podium, one card per player. CSS runs the marks
 * (finale.css); this loop counts the totals, throws the dice and plays the sounds. A tap skips on this phone only.
 */
export class FinalePage {
  readonly element=el('section','folio finale')
  private actions=el('div','folio-actions')
  private ribbons:HTMLElement[]=[]
  private pad:Pad
  private podium:Podium
  private raf=0
  private heard:number
  private rest=false
  private offered=''
  private readonly start:number
  constructor(v:View, inspect:(at:number)=>void) {
    const fin=v.fin!, order=ranking(fin), box=el('div','folio-content'), head=el('header','title')
    this.start=performance.now()-fin.age
    const winners=order.filter(seat=>fin.rank[seat]===1)
    const line=order.length===1?v.seats[0].n:winners.length===1?fill('winner',v.seats[winners[0]].n):t('tie')
    head.append(mark(el('span','edition',t('final')),MARK.HEADLINE),mark(el('h1','headline',line),MARK.WIN))
    this.pad=new Pad(v,order)
    this.podium=new Podium(v,order)
    const cards=el('ol','cards')
    order.forEach((seat,place)=>cards.append(this.card(v,seat,place,inspect)))
    mark(box,MARK.PAD_OUT).append(head,this.podium.element,cards,this.actions)
    this.element.append(box,this.pad.element)
    const age=this.age()
    this.element.style.setProperty('--age',Math.round(age)+'ms')
    this.heard=age
    // The first tap only skips; nothing under the finger reacts to it.
    this.element.addEventListener('click',e=>{
      if(this.rest)return
      e.stopPropagation();e.preventDefault()
      this.skip()
    },true)
    if(lowMotion.matches||age>=MARK.LENGTH)this.settle()
    else this.tick()
  }
  private age(){return performance.now()-this.start}
  private card(v:View,seat:number,place:number,inspect:(at:number)=>void) {
    const s=v.seats[seat], fin=v.fin!, id=fin.titles[seat].id
    const item=mark(el('li'),MARK.CARDS+place*MARK.CARD_STEP)
    const card=button('card','',()=>inspect(seat))
    card.style.setProperty('--seat',colour(s.c))
    card.classList.toggle('winner',fin.rank[seat]===1)
    const name=el('span','card-name',s.n), words=el('span','card-words')
    if(v.me.at===seat)name.append(' ',el('i','me',t('me')))
    mark(words,MARK.TITLES+place*MARK.TITLE_STEP+120).append(el('strong','',t(`award.${id}`)),el('small','',reason(fin,seat)))
    const ribbon=mark(el('span','ribbon'),MARK.RECORD)
    ribbon.hidden=true
    this.ribbons[seat]=ribbon
    card.append(mark(medal(id),MARK.TITLES+place*MARK.TITLE_STEP),name,words,el('b','',fill('pointsOf',s.total)),menuIcon('forward'),ribbon)
    item.append(card)
    return item
  }
  /** Record places may come a moment later than the result; the TV's skip moves everyone to the end. */
  update(v:View,armed:boolean,dispatch:Fire,records:()=>void) {
    const fin=v.fin!
    if(fin.age>=fin.ms&&!this.rest)this.skip()
    fin.rec.forEach((place,seat)=>{
      const ribbon=this.ribbons[seat]
      ribbon.hidden=place==null
      ribbon.classList.toggle('top',place===1)
      ribbon.textContent=place==null?'':place===1?t('recordTop'):fill('recordPlace',place)
    })
    const offer=`${v.admin&&armed}|${!!v.hall}`
    if(offer===this.offered)return
    this.offered=offer
    this.actions.replaceChildren()
    if(v.admin&&armed)this.actions.append(folioButton('rematch','repeat',t('again'),true,()=>dispatch('rematch')))
    if(v.hall)this.actions.append(folioButton('records','star',t('records'),false,records))
    if(v.admin&&armed)this.actions.append(folioButton('menu','home',t('menu'),false,()=>dispatch('menu')))
  }
  private tick=()=>{
    const age=this.age()
    this.pad.count(age)
    this.podium.draw(age)
    this.sound(this.heard,age)
    this.heard=age
    if(age>=MARK.LENGTH)this.settle()
    else this.raf=requestAnimationFrame(this.tick)
  }
  /** The TV's cues between two frames; a page that slept does not catch up. */
  private sound(from:number,to:number) {
    if(to-from>400)return
    const passed=(at:number)=>at>from&&at<=to
    const row=[...Array(6).keys()].some(i=>passed(MARK.UPPER+i*MARK.ROW))||[...Array(7).keys()].some(i=>passed(MARK.LOWER+i*MARK.ROW))
    if(row)play('tally',.6)
    if(passed(MARK.BONUS)||passed(MARK.EXTRA))play('stamp',.7)
    if(passed(MARK.TOTAL+MARK.TOTAL_MS))play('score')
    const n=this.ribbons.length
    this.ribbons.forEach((ribbon,i)=>{
      if(passed(MARK.WIN-(n>1?MARK.DROP_SPAN*i/(n-1):0)))play('dice_impact')
      if(passed(MARK.TITLES+i*MARK.TITLE_STEP))play('stamp',.7)
      if(i===0&&passed(MARK.RECORD)&&this.ribbons.some(r=>!r.hidden))play('record')
    })
    if(passed(MARK.WIN))play('fanfare')
  }
  private skip() {
    if(this.heard<MARK.WIN)play('fanfare')
    this.settle()
  }
  /** The rest state: everything in place and still. */
  private settle() {
    this.rest=true
    cancelAnimationFrame(this.raf)
    this.element.classList.add('rest')
    this.pad.remove()
    this.podium.draw(Infinity)
  }
  stop() {
    cancelAnimationFrame(this.raf)
    this.pad.remove()
    this.podium.stop()
  }
}
