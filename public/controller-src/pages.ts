import { button, colour, el, type View } from './model'
import { face } from './medal'
import { t } from './text'
import { menuIcon } from './icons'
export type Fire=(op:string,at?:number)=>void

function playerRows(v:View, inspect:(at:number)=>void){
  const list=el('ol','standing')
  v.seats.forEach((s,i)=>{
    const row=el('li')
    const b=button('person','',()=>inspect(i))
    b.dataset.seat=String(i)
    b.style.setProperty('--seat',colour(s.c))
    b.append(face(s),el('span','person-name',s.n))
    if(!s.online)b.append(el('small','',t('away')))
    b.append(el('b','',String(s.total)))
    row.append(b);list.append(row)
  })
  return list
}

/** A button of the folio pages: the game's icon and one label. */
export function folioButton(action:string, icon:string, text:string, primary:boolean, press:()=>void){
  const b=button(primary?'gold':'secondary','',press)
  b.append(menuIcon(icon),el('span','',text))
  b.dataset.action=action
  return b
}

export function showPage(v:View, armed:boolean, dispatch:Fire, inspect:(at:number)=>void, confirmExit:()=>void,exitLobby:()=>void,records:()=>void){
  const panel=el('section','folio')
  const box=el('div','folio-content')
  const pause=v.s==='pause', setup=v.s==='setup'
  const heading=el('header','title')
  const title=pause?t('stopped'):setup?t('setup'):t('title')
  heading.append(el('span','edition',setup||pause?'Yahtzee':t('rule')),el('h1','',title))
  box.append(heading)
  const admin=v.admin&&armed
  const actions=el('div','folio-actions')
  const operation=(op:string,text:string,primary=false,blocked=false)=>{
    const icon=({start:'play',setup:'setup',back:'back',remote:'remote',resume:'play',resumeSaved:'save'} as Record<string,string>)[op]
    const b=folioButton(op,icon??'info',text,primary,()=>dispatch(op))
    b.disabled=blocked
    return b
  }
  // Records open on this phone only, so every player may look at them.
  const hall=()=>folioButton('records','star',t('records'),false,records)
  if(pause) {
    box.append(playerRows(v,inspect))
    if(admin){
      actions.append(operation('resume',t('resume'),true))
      if(v.localGame)actions.append(folioButton('leaveSaved','save',t('leaveSaved'),false,()=>dispatch('leaveSaved')))
      actions.append(button('secondary',t(v.localGame?'leaveDiscard':'menu'),confirmExit))
    }
    else box.append(el('p','note',t('waiting')))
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
        if(v.hall)actions.append(hall())
        const menu=v.phoneMenu
        const exit=menu?.route==='menu'&&menu.rows.find(row=>row.key==='exit'&&row.enabled)
        if(v.s==='menu'&&exit)actions.append(folioButton('exit','log_out',exit.label,false,exitLobby))
      }
    } else {
      box.append(el('p','note',t('ready')))
      if(v.hall)actions.append(hall())
    }
  }
  box.append(actions)
  panel.append(box)
  return panel
}
