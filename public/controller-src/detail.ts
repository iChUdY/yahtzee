import { button, colour, el, order, type Seat, type View } from './model'
import type { Fire } from './pages'
import { Sheet } from './sheet'
import { play } from './sound'
import { category, decimal, percent, t } from './text'

/** One player's score card, with the match statistics once it is finished; also the question before leaving. */
export class Detail extends Sheet {
  private card=-1
  private key=''
  private tabs=el('div','inspect-tabs')
  constructor(readonly view:()=>View, readonly dispatch:Fire, changed:()=>void) {
    super('detail-title',changed)
  }
  close() {
    this.card=-1;this.key=''
    super.close()
  }
  // Score inspection never reserves a turn or transmits a player change.
  inspect(at:number) {
    const seats=this.view().seats
    if(!seats[at])return
    this.card=at
    this.tabs.replaceChildren()
    seats.forEach((s,i)=>{
      const tab=button('inspect-tab',s.n,()=>{
        this.card=i
        this.paintCard(this.view().seats[i])
      })
      tab.style.setProperty('--seat',colour(s.c))
      this.tabs.append(tab)
    })
    this.body.replaceChildren(this.tabs)
    this.show(t('table'))
    this.paintCard(seats[at])
    this.tabs.scrollLeft=(this.tabs.children[at] as HTMLElement).offsetLeft-this.tabs.offsetLeft
  }
  private paintCard(s:Seat) {
    if(!s)return
    const oldY=this.body.scrollTop
    Array.from(this.tabs.children).forEach((tab,i)=>tab.setAttribute('aria-pressed',String(this.card===i)))
    const rows=el('table','ledger')
    rows.setAttribute('aria-label',s.n)
    const add=(name:string,amount:number|string|null|undefined,cls='')=>{
      const row=el('tr',cls)
      const title=el('th','',name);title.scope='row'
      row.append(title,el('td','',amount==null?'–':String(amount)))
      rows.append(row)
    }
    order.forEach(at=>{
      add(category(at),s.scores[at])
      if(at===5){add(t('upper'),s.upper,'sum');add(t('bonus'),s.bonus,'sum')}
    })
    add(t('lower'),s.lower,'sum')
    add(t('extra'),s.joker,'sum')
    add(t('total'),s.total,'sum final')
    const stats=this.view().fin?.stats[this.card]
    if(stats){
      const row=el('tr','part'), title=el('th','',t('details'))
      title.scope='colgroup';title.colSpan=2
      row.append(title);rows.append(row)
      add(t('stat.rolls'),stats.rolls)
      add(t('stat.perTurn'),stats.turns?decimal(stats.rolls/stats.turns):null)
      add(t('stat.yahtzees'),stats.yz)
      add(t('stat.zeros'),stats.zeros)
      add(t('stat.best'),stats.best)
      add(t('stat.first'),stats.first)
      add(t('stat.luck'),percent(stats.luck))
    }
    this.body.querySelector('table')?.remove()
    this.body.append(rows)
    this.body.scrollTop=oldY
  }
  refresh(v:View) {
    if(!this.open)return
    if(this.card>=0){
      const seat=v.seats[this.card]
      if(!seat)this.close()
      else this.paintCard(seat)
    }else if(v.t!==this.key)this.close()
  }
  confirm(){
    const v=this.view()
    this.key=v.t
    this.card=-1
    const content=el('section','choice')
    const ok=button('gold',t(v.localGame?'leaveDiscard':'menu'),()=>{
      if(!this.root.open||v.t!==this.view().t)return
      this.close()
      this.dispatch('menu')
    })
    ok.dataset.action='menu'
    content.append(ok)
    this.body.replaceChildren(content)
    this.show(t('exit'),t('cancel'))
    play('select')
  }
}
