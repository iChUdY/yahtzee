import { stamp } from './art'
import { ease, MARK, mark } from './mark'
import { face } from './medal'
import { el, type View } from './model'
import { category, t } from './text'

// Printed scorepad order, as on the TV: Yahtzee before chance.
const upper=[0,1,2,3,4,5], lower=[6,7,8,9,10,11,12]

/**
 * The scorepad of the whole table. Every cell knows its line (category) and its place (player), so the same
 * cells make columns of players in portrait and rows of players in landscape.
 */
export class Pad {
  readonly element=el('div','pad')
  private totals:{node:HTMLElement;points:number}[]=[]
  private names:{node:HTMLElement;name:string}[]=[]
  private observer=new ResizeObserver(()=>this.fit())
  /** [order] holds the seats from the winner to the last one. */
  constructor(v:View, order:number[]) {
    const fin=v.fin!
    this.element.setAttribute('aria-hidden','true')
    this.element.style.setProperty('--players',String(order.length))
    mark(this.element,MARK.PAD_IN,MARK.PAD_OUT)
    const put=(node:HTMLElement,line:number,place:number,cls:string)=>{
      node.className+=' '+cls
      node.style.setProperty('--line',String(line))
      node.style.setProperty('--place',String(place+2))
      // Players begin in their table seats and slide to their places, the better one above the others.
      if(place>=0){
        mark(node,MARK.REORDER).style.setProperty('--shift',String(order[place]-place))
        node.style.zIndex=String(order.length-place)
      }
      this.element.append(node)
      return node
    }
    const label=(line:number,text:string,cls:string,at?:number)=>{
      const node=put(el('span','pad-label'),line,-1,cls)
      if(at!==undefined){
        const plate=stamp(at,true)
        plate.classList.toggle('sign',!plate.firstElementChild)
        node.append(plate)
      }
      node.append(el('span','',text))
    }
    label(1,t('final'),'pad-title')
    order.forEach((seat,place)=>{
      const s=v.seats[seat], name=el('small','',s.n)
      put(el('i'),2,place,'pad-strip')
      const head=put(el('span'),1,place,'pad-head')
      head.append(face({...s,st:undefined}),name)
      this.names.push({node:name,name:s.n})
      head.firstElementChild!.append(mark(el('b','rank r'+fin.rank[seat],String(fin.rank[seat])),MARK.REORDER+MARK.REORDER_MS))
    })
    const row=(line:number,cls:string,at:number,value:(seat:number)=>number|null|undefined,bonus=false)=>order.forEach((seat,place)=>{
      const n=value(seat)
      const cell=put(el('span','pad-cell'),line,place,cls)
      const won=bonus&&!!n
      cell.append(mark(el('span',won?'pad-stamp':n?'pad-ink':'pad-ink none',won?'+'+n:bonus?'–':String(n??'–')),at))
    })
    upper.forEach((at,i)=>{label(2+i,category(at),'line',at);row(2+i,'line',MARK.UPPER+i*MARK.ROW,seat=>v.seats[seat].scores[at])})
    label(8,t('upper'),'sum');row(8,'sum',MARK.UPPER_SUM,seat=>v.seats[seat].upper)
    label(9,t('bonus'),'sum');row(9,'sum',MARK.BONUS,seat=>v.seats[seat].bonus,true)
    lower.forEach((at,i)=>{label(10+i,category(at),'line',at);row(10+i,'line',MARK.LOWER+i*MARK.ROW,seat=>v.seats[seat].scores[at])})
    label(17,t('extra'),'sum');row(17,'sum',MARK.EXTRA,seat=>v.seats[seat].joker,true)
    label(18,t('total'),'total')
    order.forEach((seat,place)=>{
      const node=mark(el('span','pad-ink'),MARK.TOTAL)
      put(el('span','pad-cell'),18,place,'total').append(node)
      this.totals.push({node,points:v.seats[seat].total})
    })
    this.observer.observe(this.element)
  }
  /** A name too long for its column: the first name when nobody else has it, as on the TV, or smaller letters. */
  private fit() {
    const first=(name:string)=>name.trim().split(/\s+/)[0]
    for(const {node,name} of this.names){
      const text=document.createRange()
      const wide=()=>{text.selectNodeContents(node);return text.getBoundingClientRect().width>node.parentElement!.clientWidth-3}
      node.textContent=name
      node.style.fontSize=''
      if(!wide())continue
      if(this.names.filter(other=>first(other.name)===first(name)).length===1)node.textContent=first(name)
      if(wide())node.style.fontSize='9.5px'
    }
  }
  remove() {
    this.observer.disconnect()
    this.element.remove()
  }
  /** The totals count up together. */
  count(age:number) {
    const k=ease((age-MARK.TOTAL)/MARK.TOTAL_MS)
    for(const {node,points} of this.totals){
      const text=String(Math.round(points*k))
      if(node.textContent!==text)node.textContent=text
    }
  }
}
