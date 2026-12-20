import { menuIcon } from './icons'
import { medal, face } from './medal'
import { button, colour, el, type Hall, type TitleId, type View } from './model'
import { Sheet } from './sheet'
import { date, fill, percent, t } from './text'

const titles:TitleId[]=['luck','unlucky','yahtzee','upper','straights','frugal','persistent','bigturn']

/** This TV's records on the phone alone: the ten best games and the players with their titles. */
export class HallSheet extends Sheet {
  private tab:'tabTop'|'players'='tabTop'
  private who=''
  private open_=''
  constructor(private readonly view:()=>View, changed:()=>void) {
    super('hall-title',changed)
    this.root.classList.add('hall')
  }
  records(who:string) {
    this.who=who
    this.tab='tabTop'
    // Your own profile opens first, otherwise the best one.
    const players=this.view().hall?.players??[]
    this.open_=(players.find(p=>p.id===who)??players[0])?.id??''
    this.paint()
    this.show(t('records'))
  }
  refresh(v:View) {
    if(!this.open)return
    if(v.hall)this.paint()
    else this.close()
  }
  private paint() {
    const hall=this.view().hall
    if(!hall)return
    const oldY=this.body.scrollTop
    const tabs=el('div','inspect-tabs two')
    for(const key of ['tabTop','players'] as const){
      const tab=button('inspect-tab',t(key),()=>{this.tab=key;this.paint();this.body.scrollTop=0})
      tab.setAttribute('aria-pressed',String(this.tab===key))
      tabs.append(tab)
    }
    this.body.replaceChildren(tabs,this.tab==='tabTop'?this.top(hall):this.players(hall))
    this.body.scrollTop=oldY
  }
  private empty(text:string) {
    const box=el('div','hall-empty')
    box.append(medal('upper'),el('p','',text))
    return box
  }
  private top({records}:Hall) {
    if(!records.length)return this.empty(t('recordsEmpty'))
    const list=el('ol','hall-top')
    records.forEach((r,i)=>{
      const row=el('li',r.id===this.who?'mine':''), text=el('span','hall-name')
      text.append(el('strong','',r.n),el('small','',date(r.at)))
      row.append(el('b','rank r'+(i+1),String(i+1)),face(r),text,el('b','hall-points',fill('pointsOf',r.s)))
      list.append(row)
    })
    const box=el('div')
    box.append(el('p','hall-scope',t('recordScope')),list)
    return box
  }
  private players({players}:Hall) {
    if(!players.length)return this.empty(t('playersEmpty'))
    const list=el('ol','hall-players')
    for(const p of players){
      const row=el('li',p.id===this.who?'mine':''), open=this.open_===p.id
      const head=button('hall-player','',()=>{this.open_=open?'':p.id;this.paint()})
      head.setAttribute('aria-expanded',String(open))
      head.style.setProperty('--seat',colour(p.c))
      const text=el('span','hall-name')
      text.append(el('strong','',p.n),el('small','',p.st?t('sticker')+': '+t(`award.${p.st}`):''))
      head.append(face(p),text,el('b','hall-points',fill('pointsOf',p.b)),menuIcon('forward'))
      row.append(head)
      if(open)row.append(this.profile(p))
      list.append(row)
    }
    return list
  }
  private profile(p:Hall['players'][number]) {
    const box=el('div','hall-profile'), facts=el('dl','hall-facts'), won=el('ul','hall-titles')
    for(const [name,value] of [[t('stat.games'),p.g],[t('stat.top'),p.b],[t('stat.average'),p.a],[t('stat.luck'),percent(p.l)]]){
      const fact=el('div')
      fact.append(el('dt','',String(name)),el('dd','',String(value)))
      facts.append(fact)
    }
    won.setAttribute('aria-label',t('titles'))
    for(const id of titles){
      const n=p.t[id]??0, item=el('li',n?'':'none')
      item.append(medal(id,!n),el('span','',t(`award.${id}`)),el('b','','×'+n))
      won.append(item)
    }
    box.append(facts,won)
    return box
  }
}
