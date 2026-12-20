import { controller } from '@yahtzee/controller/bridge'
import { bindPhoneMenu } from '@yahtzee/controller/phone-menu'
import { cloth, stamp } from './art'
import { menuIcon } from './icons'
import { Cup } from './gesture'
import { Rack } from './rack'
import { Detail } from './detail'
import { endView, FinalePage } from './finale'
import { HallSheet } from './hall'
import { face } from './medal'
import { showPage } from './pages'
import { button, colour, el, order, type View } from './model'
import { category, locale, t } from './text'
import { play, setAudioActive, setSoundPreference, silence, soundIsOn, toggleSound } from './sound'

const app=document.getElementById('app')!
let view:View
let mode=''
let who=''
let lang=''
let armed=false
let cold=true
let pending=''
let gripping=false
let noticeTimer=0
let prizeTimer=0
let lastSalute:number|undefined
let lastAward:number|undefined
let waitingTimer=0
let curtain=0
let finale:FinalePage|undefined
const form=el('section','table')
const top=el('section','surface')
const tabs=el('nav','seats')
const rack=new Rack(at=>send('hold',at))
const shelf=el('section','shelf')
const footer=el('footer','footer')
const tip=el('p','tip')
const plaque=el('div','plaque')
const announcement=el('p','announcement')
const prize=el('div','prize')
const dock=el('section','dock')
const round=el('span','round')
const active=el('strong','active-name')
const stampScore=el('span','current-score')
const table=button('foot','',()=>openCard())
const pause=button('foot','',()=>send('pause'))
const phoneSound=el('button','foot phone-sound')
phoneSound.type='button'
phoneSound.setAttribute('role','switch')
phoneSound.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="sound-waves" d="M15.5 9a4 4 0 0 1 0 6m2.8-8.8a8 8 0 0 1 0 11.6"/><path class="sound-mute" d="m16 10 5 5m0-5-5 5"/></svg>'
phoneSound.addEventListener('click',event=>{
  const before=soundIsOn()
  toggleSound(event);refreshSound()
  if(before!==soundIsOn())parent.postMessage({yahtzeeSound:location.hash.slice(1),enabled:soundIsOn()},location.origin)
})

function refreshSound(){
  const label=t('phoneSound')
  phoneSound.title=label
  phoneSound.setAttribute('aria-label',label)
  phoneSound.setAttribute('aria-checked',String(soundIsOn()))
  phoneSound.disabled=!armed
}
const link=controller({
  view(v,me,language){receive(v as View,me?.id??'',language)},
  resume(){armed=true;setAudioActive(audible());if(curtain)landed(true);render(false)},
  suspend(){phoneMenu.suspend();revoke()},
  soundPreference(enabled){setSoundPreference(enabled);refreshSound()},
})

/** The table and the end of match may sound; the menus stay quiet. */
const audible=()=>armed&&(mode==='play'||mode==='results')
/** The last score stays on this table until the TV opens the results. */
function settling(next:View):View {
  return {...view,t:'',seats:next.seats,award:next.award,salute:undefined,fin:next.fin,roll:undefined,
    me:{...view.me,active:false,canRoll:false,canHold:false,eligible:Array(13).fill(null)}}
}
function receive(latest:View,id:string,language:string){
  clearTimeout(curtain);curtain=0
  const previous=view
  const reset=lang!==language||who!==id
  if(reset){if(who!==id)revoke();lang=language;who=id;locale(lang)}
  if(!latest.s || !Array.isArray(latest.seats) || !latest.me){view=latest;revoke();return}
  const local=armed&&!cold&&!reset
  // The station renews the host's lease when the match ends, so this view may be the first one of the new lease.
  const over=endView(latest), wait=over&&!reset&&mode==='play'&&previous?.s==='play'?-latest.fin!.age:0
  if(wait>0)curtain=window.setTimeout(()=>receive({...latest,fin:{...latest.fin!,age:0}},id,language),wait)
  view=wait>0?settling(latest):latest
  const next=over&&wait<=0?'results':view.s
  if(previous?.t!==view.t||previous?.a!==view.a||previous?.me?.at!==view.me?.at||mode!==next){
    cup.abort()
    pending=''
    cancelWait()
  }
  if(mode!==next||reset){
    detail.close()
    hall.close()
    rack.stop()
    silence()
    finale?.stop()
    finale=undefined
    clearTimeout(prizeTimer)
    prize.hidden=true
    mode=next
    if(mode==='play'){
      app.replaceChildren(form)
      updateButtons()
    }
    setAudioActive(audible())
  }
  const event=view.salute
  if(view.roll)prize.hidden=true
  if(event&&event.id!==lastSalute&&local&&mode==='play'&&!view.roll&&event.age<250){
    const title=(event.count>1?event.count+'. ':'')+'YAHTZEE!'
    showPrize(title,view.rollBonus?'+'+view.rollBonus+' bonus':'',event.tier,undefined,event.ms)
    silence('frost1')
    silence('frost2')
    silence('frost3')
    play(`frost${event.tier}`,.74)
  }
  if(event)lastSalute=event.id
  if(local||!curtain)landed(local)
  const online=(view as any).webOnline===true
  chatFoot.hidden=!online
  leaveFoot.hidden=!(online&&!view.admin)
  if(online){
    const sp=(view as any).webSpectators??0
    const un=(view as any).webUnread??0
    chatFoot.textContent=`Chat${un>0?` (${un})`:''} · 👁 ${sp}`
  }
  detail.refresh(view)
  hall.refresh(view)
  render(local)
  cold=false
}

/** A new score is honoured once; the last one of the match as long as the table shows it. */
function landed(fresh:boolean){
  const award=view.award
  if(award?.id===lastAward)return
  lastAward=award?.id
  if(award&&fresh&&mode==='play'&&(curtain||(award.age??0)<220))celebrate(award)
}

const menuWrap=el('div','phone-menu-wrap')
const menuCard=el('section','phone-menu-card')
menuWrap.append(menuCard)
const phoneMenu=bindPhoneMenu(menuCard,link,menuIcon)

const cup=new Cup(link,()=>mayRoll()?view.t:null,()=>send('roll'),state=>{gripping=state;hint()})
const sheet=()=>{cup.abort();if(mode==='play')updateButtons()}
const detail=new Detail(()=>view,send,sheet)
const hall=new HallSheet(()=>view,sheet)
const tiles=order.map(at=>{
  const b=button('tile','',()=>{
    send('score',at)
  })
  b.dataset.category=String(at)
  b.append(stamp(at),el('b','price'))
  return b
})
function safe(){
  return !!view && armed && !document.hidden && !pending && !!view.t && !detail.open
}
function canPlay(){
  return safe()&&mode==='play'&&!view.roll&&view.me.active&&view.me.at>=0&&view.me.at===view.a
}
function mayRoll(){return canPlay()&&view.me.canRoll}
function permitted(op:string,at?:number){
  if(op==='pause')return safe()&&mode==='play'&&(view.phonePause??view.admin)
  if(op==='roll')return mayRoll()
  if(op==='hold')return canPlay() && view.me.canHold
  if(op==='score')return canPlay()&&at!==undefined&&view.me.eligible[at]!=null
  return safe()&&view.admin
}
function send(op:string, at?:number){
  if(!permitted(op,at))return
  const token=view.t
  pending=token
  blockUI()
  const fail=(code:string)=>{
    if(!armed||pending!==token||view.t!==token)return
    pending=''
    cancelWait()
    if(code!=='suspended'){
      announce(t(code==='saved'?'saved':'error'))
      play('reject')
    }
    render(false)
  }
  link.action({op:op==='pause'&&view.phonePause?'pauseGame':op,t:token,...(at===undefined?{}:{at})}).then(()=>{
    // ACK and ordered projection travel separately. Never let a double tap
    // submit a second action before an updated authority token arrives.
    if(pending===token)waitingTimer=window.setTimeout(()=>fail('timeout'),4200)
  }).catch((e:{code:string})=>fail(e.code))
}
function cancelWait(){clearTimeout(waitingTimer);blockUI()}
function blockUI(){app.toggleAttribute('data-busy',!!pending)}
function revoke(){
  armed=false
  cold=true
  pending=''
  cancelWait()
  clearTimeout(noticeTimer)
  clearTimeout(prizeTimer)
  if(curtain){clearTimeout(curtain);curtain=0;lastAward=undefined}
  announcement.hidden=true;prize.hidden=true
  cup.abort()
  detail.close()
  hall.close()
  rack.stop()
  setAudioActive(false)
  refreshSound()
}
function announce(text:string){
  clearTimeout(noticeTimer)
  announcement.hidden=false
  announcement.textContent=text
  noticeTimer=window.setTimeout(()=>{announcement.hidden=true},2400)
}
function celebrate(event:NonNullable<View['award']>){
  const name=view.seats[event.seat]?.n??''
  const extra=(event.bonus?' +'+event.bonus+' bonus':'')+(event.upper?' +'+event.upper:'')
  showPrize(category(event.row)+'  +'+event.pts,extra,0,name)
  play('score')
}
function showPrize(title:string,extra:string,tier:number,name?:string,duration=1600){
  clearTimeout(prizeTimer)
  prize.replaceChildren(el('strong','',title))
  if(name)prize.firstElementChild!.prepend(el('span','scorer',name),' · ')
  if(extra)prize.append(el('b','',extra))
  prize.classList.toggle('salute',tier>0)
  prize.style.animationDuration=duration+'ms'
  for(let i=0;i<tier*4;i++){
    const bit=el('i')
    bit.style.left=(i%2===0?i+1:98-i)+'%'
    bit.style.animationDelay=(i%5)*65+'ms'
    prize.append(bit)
  }
  prize.hidden=false
  prize.getAnimations({subtree:true}).forEach(a=>{a.currentTime=0})
  prizeTimer=window.setTimeout(()=>{prize.hidden=true},duration)
}
function openCard(at?:number){
  if(view.seats.length && !detail.open)detail.inspect(at??(view.me.at>=0?view.me.at:Math.max(0,view.a)))
}
const records=()=>hall.records(who)
function render(live:boolean) {
  if(!view?.s)return
  if(view.phoneMenu && mode==='pause'){
    if(!app.contains(menuWrap))app.replaceChildren(menuWrap)
    phoneMenu.render(armed ? view.phoneMenu : {...view.phoneMenu,rows:view.phoneMenu.rows.map(row=>({...row,enabled:false}))})
    return
  }
  phoneMenu.render(null)
  if(mode==='play') {
    refreshTabs()
    rack.update(view,canPlay()&&view.me.canHold,live)
    updateButtons()
    return
  }
  if(mode==='results'){
    if(!finale){
      finale=new FinalePage(view,openCard)
      app.replaceChildren(finale.element)
    }
    finale.update(view,armed,send,records)
    return
  }
  const old=app.firstElementChild?.scrollTop??0
  const focused=document.activeElement instanceof HTMLElement ? document.activeElement.dataset.action : ''
  app.replaceChildren(showPage(view,armed,send,openCard,()=>detail.confirm(),exitLobby,records))
  if(app.firstElementChild)app.firstElementChild.scrollTop=old
  if(focused)app.querySelector<HTMLButtonElement>('[data-action="'+focused+'"]')?.focus({preventScroll:true})
}
function exitLobby() {
  const menu=view.phoneMenu
  const row=menu?.route==='menu'&&menu.rows.find(row=>row.key==='exit'&&row.enabled)
  if(view.s!=='menu'||!view.admin||!safe()||!menu||!row)return
  const token=view.t
  pending=token
  render(false)
  const fail=(e?:{code?:string})=>{
    if(!armed||pending!==token||view.t!==token)return
    pending=''
    cancelWait()
    if(e?.code!=='suspended'){announce(t('error'));play('reject')}
    render(false)
  }
  void link.action({op:'menuAction',route:menu.route,revision:menu.revision,row:row.key}).then(()=>{
    if(pending===token)waitingTimer=window.setTimeout(fail,4200)
  },fail)
}
function refreshTabs(){
  const hasChanged=tabs.dataset.active!==String(view.a)||tabs.children.length!==view.seats.length
  tabs.dataset.active=String(view.a)
  while(tabs.childElementCount>view.seats.length)tabs.lastElementChild?.remove()
  view.seats.forEach((s,i)=>{
    let b=tabs.children.item(i) as HTMLButtonElement|null
    if(!b) {
      b=button('seat','',()=>openCard(i))
      b.append(el('strong'),el('span'))
      b.dataset.seat=String(i)
      tabs.append(b)
    }
    b.classList.toggle('turn',view.a===i)
    b.classList.toggle('offline',!s.online)
    b.style.setProperty('--seat',colour(s.c))
    b.firstElementChild!.textContent=String(s.total)
    b.lastElementChild!.textContent=s.n
    b.setAttribute('aria-label',s.n+' · '+s.total+(view.a===i?' · '+t('wait'):'')+(!s.online?' · '+t('away'):''))
  })
  if(hasChanged){
    const selected=tabs.children[view.a] as HTMLElement|undefined
    if(selected)tabs.scrollLeft=selected.offsetLeft+selected.offsetWidth/2-tabs.offsetLeft-tabs.clientWidth/2
  }
}
function hint(){
  const s=view?.seats?.[view.a]
  if(!s)return
  const mine=view.me.at===view.a
  const actor=!mine||view.me.at<0
  let text=t('choose')
  if(view.fin)text=t('final')
  else if(view.roll)text=t('rolling')
  else if(view.rollBonus)text=t('joker')+' · +'+view.rollBonus
  else if(!s.online)text=t('away')+' · '+s.n
  else if(actor)text=t(view.me.at<0?'youWatch':'wait')+' · '+s.n
  else if(gripping)text=t('shaken')
  else if(view.me.bonus)text=t('joker')+' · +'+view.me.bonus
  else if(view.me.canRoll)text=t(view.rolls?'keep':'charge')
  tip.textContent=text
}
function updateButtons(){
  if(!view?.me)return
  const s=view.seats[view.a]
  if(!s)return
  const mine=view.me.at===view.a
  const ready=canPlay()
  cup.update(view.rolls,mayRoll(),view.shake)
  cup.button.hidden=!mine
  const focus=mine&&!view.fin?t('you'):s.n
  round.textContent=t('round')+' '+Math.min(view.round,13)+' / 13'
  active.textContent=view.roll?t('rolling'):focus
  stampScore.textContent=t('upper')+': '+s.upper+' / 63'+(s.bonus>0?'  +'+s.bonus:'')
  const picKey=[view.a,s.n,s.st].join('|')
  if(plaque.dataset.id!==picKey){
    plaque.replaceChildren(face(s),el('small','',s.bot?t('bots'):s.n))
    plaque.dataset.id=picKey
  }
  plaque.hidden=mine
  table.textContent=t('table');pause.textContent=t('pause')
  refreshSound()
  pause.hidden=!(view.phonePause??view.admin)||!armed
  pause.disabled=!safe()
  hint()
  const preview=view.roll?[]:view.scorePreview??view.me.eligible
  const totalPossible=preview.filter(x=>x!=null).length
  tiles.forEach((b,i)=>{
    const at=order[i]
    const score=s.scores[at], potential=preview[at]
    const chosen=score!=null
    b.disabled=!ready||chosen||view.me.eligible[at]==null
    b.classList.toggle('used',chosen)
    b.classList.toggle('possible',!chosen&&potential!=null&&potential>0)
    b.classList.toggle('scratch',!chosen&&potential===0)
    b.classList.toggle('forced',ready&&!chosen&&potential!=null&&totalPossible===1)
    b.lastElementChild!.textContent=String(score??potential??'–')
    b.setAttribute('aria-label',category(at)+': '+(chosen?t('done')+' '+score:potential===0?t('scratch')+' · 0':potential??t('na')))
  })
}

top.append(tabs,rack.element)
shelf.append(...tiles)
dock.append(el('div','info'),cup.button,plaque)
dock.firstElementChild!.append(round,active,stampScore,prize)
let chatHold=0, chatHeld=false
const chatFoot=button('foot','Chat',()=>{if(chatHeld){chatHeld=false;return}link.sample({op:'webChat'})})
chatFoot.onpointerdown=()=>{chatHeld=false;clearTimeout(chatHold);chatHold=window.setTimeout(()=>{chatHeld=true;link.sample({op:'webReactMenu'})},360)}
chatFoot.onpointerup=chatFoot.onpointercancel=()=>clearTimeout(chatHold)
chatFoot.oncontextmenu=e=>{e.preventDefault();chatHeld=true;clearTimeout(chatHold);link.sample({op:'webReactMenu'})}
chatFoot.hidden=true
const leaveFoot=button('foot','Odejít',()=>link.sample({op:'webLeave'}))
leaveFoot.hidden=true
footer.append(table,chatFoot,pause,leaveFoot,phoneSound)
form.append(top,shelf,dock,tip,footer)
announcement.setAttribute('role','alert')
prize.setAttribute('role','status')
tip.setAttribute('role','status')
announcement.hidden=true;prize.hidden=true
document.body.append(announcement)
cloth()
window.addEventListener('blur',()=>cup.abort())
window.addEventListener('orientationchange',()=>cup.abort())
matchMedia('(orientation: landscape)').addEventListener('change',()=>cup.abort())
document.addEventListener('keydown',e=>{if(e.repeat&&[' ','Enter'].includes(e.key))e.preventDefault()})
