import { avatar, button, colour, el, order, type Seat, type View } from './model'
import { category, t } from './text'
import { play } from './sound'
import { menuIcon } from './icons'
export type Fire=(op:string,at?:number)=>void

export function playerRows(v:View,finish:boolean, inspect:(at:number)=>void){
  const list=el('ol','standing')
  const rows=v.seats.map((s,i)=>({s,i}))
  if(finish)rows.sort((a,b)=>b.s.total-a.s.total)
  for(const {s,i} of rows){
    const row=el('li')
    const winner=v.res?.winner?.includes(i)
    const b=button('person'+(winner?' winner':''),'',()=>inspect(i))
    b.dataset.seat=String(i)
    b.style.setProperty('--seat',colour(s.c))
    b.append(avatar(s),el('span','person-name',s.n))
    if(winner)b.append(menuIcon('star'))
    if(!s.online)b.append(el('small','',t('away')))
    b.append(el('b','',String(s.total)))
    row.append(b);list.append(row)
  }
  return list
}

export function endView(v:View) {return v.s==='results'||v.podium===true&&v.phase==='finished'&&!!v.res}

export function showPage(v:View, armed:boolean, dispatch:Fire, inspect:(at:number)=>void, confirmExit:()=>void,exitLobby:()=>void){
  const panel=el('section','folio')
  const box=el('div','folio-content')
  const over=endView(v),pause=v.s==='pause', setup=v.s==='setup'
  const heading=el('header','title')
  const title=over?t('results'):pause?t('stopped'):setup?t('setup'):t('title')
  heading.append(el('span','edition',setup||pause||over?'Yahtzee':t('rule')),el('h1','',title))
  box.append(heading)
  const admin=v.admin&&armed
  const actions=el('div','folio-actions')
  const operation=(op:string,text:string,primary=false,blocked=false)=>{
    const b=button(primary?'gold':'secondary','',()=>dispatch(op))
    const icon=({start:'play',setup:'setup',back:'back',remote:'remote',resume:'play',resumeSaved:'save',menu:'home',rematch:'repeat'} as Record<string,string>)[op]
    b.append(menuIcon(icon??'info'),el('span','',text))
    b.disabled=blocked
    b.dataset.action=op
    return b
  }
  if(over||pause) {
    if(over){
      const ids=v.res?.winner??[]
      if(ids.length)box.append(el('p','outcome',(ids.length>1?t('tie'):t('win'))+': '+ids.map(i=>v.seats[i]?.n).join(' · ')))
    }
    box.append(playerRows(v,over,inspect))
    if(admin){
      actions.append(over?operation('rematch',t('again'),true):operation('resume',t('resume'),true))
      actions.append(pause?button('secondary',t('menu'),confirmExit):operation('menu',t('menu')))
    }else if(pause)box.append(el('p','note',t('waiting')))
  } else {
    const conf=v.config
    const ready=!!conf?.ready
    if(conf){
      const cfg=el('section','settings')
      const row=el('div','preference')
      row.append(el('strong','',t('lobby')),el('b','',String(conf.connected+Number(conf.remote)+conf.bots)+' / '+conf.cap))
      cfg.append(row)
      if(setup&&admin){
        const local=operation('remote',t('remote')+' · '+t(conf.remote?'on':'off'),false,!!conf.remoteRequired)
        local.setAttribute('aria-pressed',String(conf.remote))
        const range=el('div','adjust')
        const less=button('step','',()=>dispatch('bots',conf.bots-1))
        const more=button('step','',()=>dispatch('bots',conf.bots+1))
        less.append(menuIcon('minus'));more.append(menuIcon('plus'))
        less.disabled=conf.bots<=0
        more.disabled=conf.bots>=(conf.maxBots??conf.cap)
        less.setAttribute('aria-label',t('botLess'))
        more.setAttribute('aria-label',t('botMore'))
        range.append(el('strong','',t('botCount')),less,el('b','',String(conf.bots)),more)
        cfg.append(local,range)
      }else {
        const bots=el('div','preference')
        bots.append(el('span','',t('botCount')),el('b','',String(conf.bots)))
        cfg.append(bots)
      }
      box.append(cfg)
    }
    if(admin){
      if(setup) {
        if(conf?.saved)box.append(el('p','note',t('saved')))
        actions.append(operation('start',t('start'),true,!ready||!!conf?.saved),operation('back',t('back')))
      } else {
        if(conf?.saved)actions.append(operation('resumeSaved',t('save'),true,!ready))
        actions.append(operation('setup',t('setup'),!conf?.saved,!ready))
        const menu=v.phoneMenu
        const exit=menu?.route==='menu'&&menu.rows.find(row=>row.key==='exit'&&row.enabled)
        if(v.s==='menu'&&exit){
          const action=button('secondary','',exitLobby)
          action.dataset.action='exit'
          action.append(menuIcon('log_out'),el('span','',exit.label))
          actions.append(action)
        }
      }
    } else box.append(el('p','note',t('ready')))
  }
  box.append(actions)
  panel.append(box)
  return panel
}

export class Detail {
  private root=el('dialog','detail')
  private before?:HTMLElement
  private card=-1
  private key=''
  private body=el('div','paper')
  private tabs=el('div','inspect-tabs')
  private head=el('header','detail-head')
  private title=el('h2','',t('table'))
  private cancel=button('secondary','',()=>this.close())
  constructor(readonly view:()=>View, readonly dispatch:Fire, readonly changed:()=>void) {
    this.title.id='detail-title'
    this.root.setAttribute('aria-labelledby',this.title.id)
    this.head.append(this.title,this.cancel)
    this.root.append(this.head,this.body)
    this.root.addEventListener('cancel',e=>{e.preventDefault();this.close()})
    document.body.append(this.root)
  }
  get open(){return this.root.open}
  private show(title:string) {
    this.title.textContent=title
    this.cancel.textContent=t('close')
    if(!this.open){
      this.before=document.activeElement instanceof HTMLElement?document.activeElement:undefined
      this.root.showModal()
      this.cancel.focus({preventScroll:true})
      this.changed()
    }
    this.body.scrollTop=0
  }
  close() {
    this.card=-1;this.key=''
    if(!this.open)return
    this.root.close()
    if(this.before?.isConnected)this.before.focus({preventScroll:true})
    this.before=undefined
    this.changed()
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
    const add=(name:string,amount:number|null|undefined,cls='')=>{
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
    const ok=button('gold',t('menu'),()=>{
      if(!this.root.open||v.t!==this.view().t)return
      this.close()
      this.dispatch('menu')
    })
    ok.dataset.action='menu'
    content.append(ok)
    this.body.replaceChildren(content)
    this.show(t('exit'))
    this.cancel.textContent=t('cancel')
    play('select')
  }
}
