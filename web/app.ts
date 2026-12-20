import {locale} from '../public/controller-src/text'
import {Detail} from '../public/controller-src/detail'
import type {View} from '../public/controller-src/model'
import {TvBoard} from './tv/stage'
import {LocalGame,isLocalMode} from './local-game'
locale('cs')
type RoomSummary = {code:string|null;title:string;phase:string;listed:boolean;locked:boolean;joined?:boolean;n:number;bots:number;spectators:number}
type ChatMsg = {id:string;n:string;text:string;at?:number;sys?:boolean;spec?:boolean;guest?:number}
type VoteState = {seatIndex:number;name:string;mode:'solo'|'multi';votes:Record<string,'bot'|'alt'>;leftMs:number}
type State = {code:string;title:string;phase:'lobby'|'play'|'pause'|'results';mode:'solo'|'online'|'local';listed?:boolean;spectators?:number;spectator?:boolean;vote?:VoteState;chat:ChatMsg[];view:View}
type Info = {account:{name:string;id:string}|null;rooms:RoomSummary[];lobbyChat?:ChatMsg[];hall:NonNullable<View['hall']>;profile:any}
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
function el<K extends keyof HTMLElementTagNameMap>(tag:K,text='',c=''){const e=document.createElement(tag);e.className=c;e.textContent=text;return e}
function btn(text:string,doIt:()=>void,primary=false){const e=el('button',text,primary?'primary':'');e.type='button';e.onclick=()=>{fx('select');doIt()};return e}
function block(...contents:HTMLElement[]){const e=el('div','','actions');e.append(...contents);return e}
function lab(title:string,control:HTMLElement){const e=el('label',title);e.append(control);return e}
function input(placeholder='', type='text'){const e=el('input');e.type=type;e.placeholder=placeholder;return e}
const screen=$('screen'), stage=$('stage'), canvasMode=matchMedia('(min-width: 700px) and (min-height: 510px)')
const guest=():Info=>({account:null,rooms:[],hall:{records:[],players:[]},profile:null})
let info:Info=guest(), state:State|null=null, zone='', code='', ws:WebSocket|null=null, lobbyWs:WebSocket|null=null, retry=0, generation=0, poll=0, local:LocalGame|null=null
if('serviceWorker' in navigator)void navigator.serviceWorker.register('./worker.js').catch(()=>{})
let port:MessagePort|null=null, frame:HTMLIFrameElement|null=null, tvBoard:TvBoard|null=null, nonce='', interaction='', toastTimer=0, busy=false, chatRender='', invite=''
let currentRoll=0,lastFX=0,lastSalute=0,unreadChat=0,chatOpenedAt=0,seenChatIds=new Set<string>(),fxTimers:number[]=[], sound=localStorage.getItem('yahtzee-sound')!=='off', soundPath='', finaleTimer=0, resultTimer=0, finaleId='', finaleDue=0, lastRattle=0
const music=new Audio(); music.preload='none';music.loop=true;music.volume=.39
const messages:Record<string,string>={login:'Přihlašovací jméno nebo heslo nesouhlasí.',credentials:'Jméno má mít 3–30 znaků bez mezer a heslo aspoň 10 znaků.',taken:'Toto přihlašovací jméno už někdo používá.',name:'Zadej přezdívku o alespoň dvou znacích.',slow:'Příliš mnoho akcí. Zkus to za chvíli.',room:'Tento stůl se nepodařilo najít.',full:'Stůl je plný nebo už rozehraný.',locked:'Tento soukromý stůl je zamčený.',players:'K zahájení potřebuješ aspoň dva hráče včetně počítače.',account:'Pro online hru se přihlas.',names:'Každý u stolu potřebuje jiné jméno.',stale:'Stůl se mezitím změnil. Zkus akci znovu.',move:'Teď tento tah nejde provést.',offline:'Online stoly potřebují připojení. Proti počítači i na střídačku můžeš hrát offline.'}
function guestNick(){
  let n=localStorage.getItem('yahtzee-guest-nick')
  if(!n){n='Host '+String(Math.floor(10+Math.random()*89));localStorage.setItem('yahtzee-guest-nick',n)}
  return n
}
function note(code:string){clearTimeout(toastTimer);const n=$('notice');n.textContent=messages[code]||code;n.hidden=false;toastTimer=window.setTimeout(()=>n.hidden=true,3200)}
async function api<T=any>(path:string,body?:object):Promise<T>{
  let r:Response
  try{r=await fetch('./api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})}catch{throw new Error('offline')}
  const d=await r.json();if(!r.ok)throw new Error(d.error||'server');return d
}
function protect(fn:()=>Promise<void>){return ()=>void fn().catch(e=>{fx('reject');note(e.message)})}
function hero(kicker:string,title:string,panel:HTMLElement,summary=''){
  const e=el('section','','hero'), intro=el('div','','intro')
  intro.append(el('span',kicker,'kicker'),el('h1',title));if(summary)intro.append(el('p',summary,'muted'))
  e.append(intro,panel);return e
}
function panel(...items:HTMLElement[]){const e=el('section','','panel');e.append(...items);return e}
function soundTrack(){
  clearTimeout(finaleTimer)
  $('audio').setAttribute('aria-pressed',String(sound))
  $('audio').textContent=sound?'Zvuk: Zap':'Zvuk: Vyp'
  if(!sound){music.pause();return}
  const final=state?.phase==='results'?state.view.fin:undefined
  const activate=(track:string)=>{
    if(soundPath!==track){soundPath=track;music.src='assets/music/'+track+'.ogg';music.loop=track!=='finale';void music.play().catch(()=>{})}
    else if(music.paused&&track!=='finale')void music.play().catch(()=>{})
  }
  if(final){
    if(final.id!==finaleId){finaleId=final.id;finaleDue=performance.now()+5700-final.age}
    const left=finaleDue-performance.now()
    if(left>0){activate('snowglass');finaleTimer=window.setTimeout(()=>activate('finale'),left)}
    else if(left>-6500){activate('finale')}
    else music.pause()
  } else activate(state?.phase==='play'||state?.phase==='pause'?'snowglass':'opening-theme')
}
function fx(key:string){
  if(!sound)return
  if(zone==='controller'&&key!=='select')return
  const a=new Audio('assets/sfx/'+key+'.wav')
  a.volume=key==='cup_rattle'?.43:.68
  void a.play().catch(()=>{})
}
function clearFX(){for(const t of fxTimers)clearTimeout(t);fxTimers=[]}
function unlockAudio(){if(sound&&music.paused)soundTrack()}
for(const event of ['pointerup','touchend','click','keydown'])window.addEventListener(event,unlockAudio,{capture:true,passive:true})
function shareSound(){if(port&&interaction)port.postMessage({type:'soundPreference',interaction,enabled:sound})}
function chooseSound(enabled:boolean){
  sound=enabled
  localStorage.setItem('yahtzee-sound',sound?'on':'off')
  if(!sound)clearFX()
  soundTrack();shareSound()
}
function setThemeColor(hex:string){
  let m=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if(!m){m=document.createElement('meta');m.name='theme-color';document.head.append(m)}
  if(m.content!==hex)m.content=hex
  document.documentElement.style.backgroundColor=hex
  document.body.style.backgroundColor=hex
}
function top(){
  $('identity').textContent=info?.account?.name||guestNick()
  $('crumb').textContent=state?(state.code+(state.spectators?` · Diváci: ${state.spectators}`:'')+(state.spectator?' · Divák':'')):'Zimní stůl'
  const playing=!!state&&(state.phase==='play'||state.phase==='pause'||state.phase==='results')
  $('conversation').hidden=true
  $('exit').hidden=!state||state.phase==='lobby'
  stage.classList.toggle('in-room',!!state)
  stage.classList.toggle('fullscreen-game',playing)
  document.documentElement.classList.toggle('lock-scroll',playing)
  const theme=!state||state.phase==='lobby'?'#230f13':state.phase==='results'?'#0a0a16':canvasMode.matches?'#0b284e':'#7c020b'
  setThemeColor(theme)
  if(!playing||state?.mode!=='online')$('chat').hidden=true
}
let toastBox:HTMLElement|null=null
function fmtTime(at?:number){
  if(!at)return ''
  return new Date(at).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'})
}
function showChatComment(m:ChatMsg){
  if(!toastBox){toastBox=el('div','','chat-toasts');stage.append(toastBox)}
  const item=el('div','',m.sys?'chat-toast chat-toast-sys':'chat-toast')
  if(m.sys){
    item.append(el('span',m.text,'chat-toast-body'))
    if(m.at)item.append(el('span',fmtTime(m.at),'chat-time'))
  }else{
    const head=el('div','','chat-toast-head')
    head.append(el('strong',m.n))
    if(m.spec)head.append(el('span','Divák','badge-spec'))
    if(m.at)head.append(el('span',fmtTime(m.at),'chat-time'))
    item.append(head,el('p',m.text,'chat-toast-body'))
  }
  toastBox.append(item)
  while(toastBox.children.length>3)toastBox.firstElementChild?.remove()
  window.setTimeout(()=>item.classList.add('fade'),4800)
  window.setTimeout(()=>item.remove(),5400)
}
const REACTIONS=[
  {kind:'fire',label:'Hustý hod!',sfx:'score'},
  {kind:'luck',label:'Štěstí jak blázen!',sfx:'fanfare'},
  {kind:'ice',label:'Au, smůla!',sfx:'reject'},
  {kind:'laugh',label:'Haha!',sfx:'select'},
  {kind:'clap',label:'Tleskám!',sfx:'tally'},
  {kind:'tension',label:'Napětí!',sfx:'cup_rattle'},
] as const
let reactPicker:HTMLElement|null=null, reactOpenedAt=0, reactStage:HTMLElement|null=null
function closeReactionPicker(){reactPicker?.remove();reactPicker=null}
function openReactionPicker(){
  if(!state||state.mode!=='online')return
  if(reactPicker){closeReactionPicker();return}
  reactOpenedAt=performance.now()
  const bar=el('div','','react-picker')
  bar.setAttribute('role','menu')
  for(const r of REACTIONS){
    const b=el('button','','react-pick-btn')
    b.type='button'
    const img=document.createElement('img')
    img.src=`assets/art/reactions/${r.kind}.webp`
    img.alt=r.label
    b.append(img,el('span',r.label))
    b.onclick=()=>{
      closeReactionPicker()
      void action('react',undefined,{kind:r.kind,nick:guestNick()}).catch(e=>note(e.message))
    }
    bar.append(b)
  }
  reactPicker=bar
  stage.append(bar)
}
function showReactionSticker(d:{kind:string;n:string;spec?:boolean}){
  const def=REACTIONS.find(x=>x.kind===d.kind)
  if(!def)return
  fx(def.sfx)
  if(!reactStage){reactStage=el('div','','react-stage');stage.append(reactStage)}
  const card=el('div','','react-card')
  const img=document.createElement('img')
  img.src=`assets/art/reactions/${def.kind}.webp`
  img.alt=def.label
  img.className='react-art'
  const meta=el('div','','react-meta')
  meta.append(el('strong',def.label,'react-title'),el('span',d.n+(d.spec?' · Divák':''),'react-who'))
  card.append(img,meta)
  reactStage.append(card)
  while(reactStage.children.length>3)reactStage.firstElementChild?.remove()
  window.setTimeout(()=>card.classList.add('out'),3600)
  window.setTimeout(()=>card.remove(),4200)
}
function toggleChatOverlay(){
  const c=$('chat')
  c.hidden=!c.hidden
  if(!c.hidden){
    chatOpenedAt=performance.now()
    unreadChat=0
    $('messages').scrollTop=$('messages').scrollHeight
    $('chat-text').focus()
    if(state&&tvBoard)tvBoard.update(state.view,state.phase==='pause',{online:state.mode==='online',spectator:state.spectator,spectators:state.spectators,unreadChat})
    push()
  }
}
function leaveToOnlineLobby(){
  generation++;clearTimeout(retry);clearInterval(poll);clearTimeout(resultTimer);clearTimeout(finaleTimer)
  closeLobbyWs()
  if(ws){ws.onclose=null;ws.close();ws=null}
  state=null;code='';zone='';currentRoll=0;lastFX=0;lastSalute=0;unreadChat=0;seenChatIds.clear();toastBox?.replaceChildren();clearFX();removeFrame();removeBoard();$('chat').hidden=true
  document.querySelectorAll('dialog.tv-pause-dialog').forEach(d=>d.remove())
  history.replaceState(null,'',location.pathname);top();soundTrack();void online()
}
function closeLobbyWs(){if(lobbyWs){lobbyWs.onclose=null;lobbyWs.close();lobbyWs=null}}
function removeFrame(){
  port?.postMessage({type:'dispose'});port?.close();port=null
  frame?.remove();frame=null;nonce='';interaction=''
}
function removeBoard(){
  tvBoard?.destroy();tvBoard?.root.remove();tvBoard=null
}
function localHome(){
  generation++;clearTimeout(retry);clearInterval(poll);clearTimeout(resultTimer);clearTimeout(finaleTimer)
  closeLobbyWs()
  if(ws){ws.onclose=null;ws.close();ws=null}
  local?.close();local=null
  state=null;code='';zone='';currentRoll=0;lastFX=0;lastSalute=0;clearFX();removeFrame();removeBoard();$('chat').hidden=true
  document.querySelectorAll('dialog.tv-pause-dialog,dialog.handoff').forEach(d=>d.remove())
  history.replaceState(null,'',location.pathname);top();soundTrack();landing();void refreshHome()
}
function editResult(r:State){
  if(!local&&r.phase==='results'&&r.view.fin)r.view.hall=info.hall
  if(r.view.s==='pause')r.view.phoneMenu=undefined
  return r
}
function renderChatInto(list:HTMLElement,msgs:ChatMsg[]){
  const stick=list.scrollHeight-list.scrollTop-list.clientHeight<50
  list.replaceChildren(...msgs.map(m=>{
    const li=el('li','',m.sys?'chat-sys':'')
    if(m.at)li.append(el('span',fmtTime(m.at),'chat-time'))
    if(!m.sys){
      li.append(el('strong',m.n))
      if(m.spec)li.append(el('span','Divák','badge-spec'))
    }
    li.append(document.createTextNode(m.text))
    return li
  }))
  if(stick)list.scrollTop=list.scrollHeight
}
function renderChat(){
  if(!state)return
  const playing=state.phase==='play'||state.phase==='pause'||state.phase==='results'
  const chatClosed=$('chat').hidden
  if(seenChatIds.size===0&&state.chat.length>0){
    for(const m of state.chat)seenChatIds.add(m.id)
  }else{
    for(const m of state.chat){
      if(!seenChatIds.has(m.id)){
        seenChatIds.add(m.id)
        if(playing&&chatClosed){if(!m.sys)unreadChat++;showChatComment(m)}
      }
    }
  }
  const tail=state.chat.at(-1)?.id||''
  if(tail===chatRender&&!screen.querySelector('.room-chat-messages:empty'))return
  chatRender=tail
  renderChatInto($('messages'),state.chat)
  const inline=screen.querySelector<HTMLElement>('.room-chat-messages')
  if(inline)renderChatInto(inline,state.chat)
}
function receive(r:State){
  if(r.code!==code)return
  const old=state?.phase, priorSeat=state?.view.a
  if(old==='lobby'&&r.phase==='play'){currentRoll=0;lastFX=0;lastSalute=0}
  state=editResult(r);top();renderChat();soundTrack()
  if(r.phase==='play'&&r.view.roll&&currentRoll!==r.view.roll.id){
    currentRoll=r.view.roll.id;clearFX()
    if(r.view.roll.age<200){fx('dice_throw');fxTimers.push(window.setTimeout(()=>fx('dice_impact'),240-r.view.roll.age),window.setTimeout(()=>fx('dice_settle'),680-r.view.roll.age))}
  }
  if(r.view.award&&r.view.award.id!==lastFX&&r.view.award.age!<250){
    lastFX=r.view.award.id
    fx('score')
  }
  if(r.view.salute&&r.view.salute.id!==lastSalute&&r.view.salute.age<400){
    lastSalute=r.view.salute.id
    fx('frost'+Math.min(3,Math.max(1,r.view.salute.count)))
  }
  if(!local&&old!=='results'&&r.phase==='results')void api<Info>('hello').then(d=>{info=d;if(state?.code===r.code&&state.phase==='results'){state.view.hall=d.hall;push()}}).catch(()=>{})
  clearTimeout(resultTimer)
  const wait=r.view.fin&&r.phase==='results'?-r.view.fin.age:0
  if(canvasMode.matches&&zone==='board'&&wait>0){
    resultTimer=window.setTimeout(()=>{if(state===r&&r.view.fin){r.view.fin.age=0;renderRoom()}},wait)
  } else renderRoom()
  if(r.mode==='local'&&old==='play'&&r.phase==='play'&&priorSeat!==undefined&&priorSeat>=0&&priorSeat!==r.view.a&&!r.view.roll&&r.view.rolls===0)handoff(r.view.seats[r.view.a]?.n)
  syncVoteDialog()
}
function syncVoteDialog(){
  const v=state?.vote
  const existing=document.querySelector<HTMLDialogElement>('dialog.tv-vote-dialog')
  if(!v||!state||state.spectator||state.view.me.at===v.seatIndex){existing?.remove();return}
  const secs=Math.max(1,Math.ceil(v.leftMs/1000))
  const myId=info?.account?.id||''
  const voted=myId?v.votes[myId]:undefined
  const d=existing||el('dialog','','tv-vote-dialog')
  const p=el('section','','panel tv-pause-panel')
  p.append(
    el('h2',`${v.name} odešel ze stolu`),
    el('p',v.mode==='solo'?`Chceš partii dohrát proti počítači, nebo stůl ukončit? (${secs} s)`:`Jak má partie pokračovat? Při remíze nebo po uplynutí času dohraje bot. (${secs} s)`,'muted'),
    btn(v.mode==='solo'?'Dohrát s botem':'Dohraje bot',ask('vote',0),!voted||voted==='bot'),
    btn(v.mode==='solo'?'Ukončit stůl':'Vyřadit hráče',ask('vote',1),voted==='alt')
  )
  d.replaceChildren(p)
  if(!existing){document.body.append(d);d.showModal()}
}
function handoff(name?:string){
  if(!name||document.querySelector('.handoff'))return
  const d=el('dialog','','handoff');d.append(panel(el('h2','Předat zařízení'),el('p','Teď hraje '+name+'.','muted'),btn('Pokračovat',()=>d.close(),true)))
  d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal()
}
const seatDetail=new Detail(()=>state!.view,()=>void 0,()=>void 0)
function confirmCancelRoom(){
  const d=el('dialog','','tv-pause-dialog')
  const p=el('section','','panel tv-pause-panel')
  p.append(
    el('h2','Zrušit stůl?'),
    el('p','Stůl se okamžitě ukončí pro všechny hráče i diváky.','muted'),
    btn('Ano, zrušit stůl',protect(async()=>{await action('cancelRoom');d.close();leaveToOnlineLobby()}),true),
    btn('Zpět',()=>d.close())
  )
  d.append(p)
  d.addEventListener('close',()=>d.remove(),{once:true})
  document.body.append(d);d.showModal()
}
function openPauseDialog(){
  if(!state||document.querySelector('dialog.tv-pause-dialog'))return
  const r=state
  const d=el('dialog','','tv-pause-dialog')
  const soundBtn=btn(sound?'Zvuk: Zapnuto':'Zvuk: Vypnuto',()=>{
    chooseSound(!sound)
    soundBtn.textContent=sound?'Zvuk: Zapnuto':'Zvuk: Vypnuto'
  })
  const items:HTMLElement[]=[
    el('h2','Pauza'),
    btn('Pokračovat',()=>{d.close();if(state?.phase==='pause')void action('resume')},true),
    soundBtn,
  ]
  if(r.mode==='online'){
    items.push(btn('Chat u stolu',()=>{d.close();toggleChatOverlay()}))
    items.push(btn('Odejít ze stolu',protect(async()=>{d.close();if(r.phase==='play'&&!r.spectator)await action('leavePlay');leaveToOnlineLobby()})))
    if(r.view.admin)items.push(btn('Zrušit stůl',()=>{d.close();confirmCancelRoom()}))
  }else{
    items.push(btn('Uložit a odejít',()=>{d.close();localHome()}))
    if(r.phase!=='results')items.push(btn('Odejít bez uložení',protect(async()=>{await action('discard');if(d.open)d.close();if(state)localHome()})))
  }
  const p=el('section','','panel tv-pause-panel');p.append(...items)
  d.append(p)
  d.addEventListener('close',()=>d.remove(),{once:true})
  document.body.append(d);d.showModal()
}
function connect(key:string,stamp:number){
  const u=new URL('ws',location.href);u.protocol=location.protocol==='https:'?'wss:':'ws:';u.searchParams.set('code',key);u.searchParams.set('nick',guestNick())
  const w=new WebSocket(u);ws=w
  w.onmessage=e=>{
    if(stamp!==generation)return;const d=JSON.parse(e.data)
    if(d.type==='closed'){note(d.reason==='cancelled'?'Hostitel zrušil stůl.':'Stůl byl ukončen.');leaveToOnlineLobby();return}
    if(d.type==='react'){showReactionSticker(d);return}
    if(d.type==='state')receive(d)
    if(d.type==='shake'&&d.t===state?.view.t)tvBoard?.preview(d.q,d.x,d.y)
  }
  w.onclose=()=>{if(stamp===generation)retry=window.setTimeout(()=>{void stateCheck(key,stamp);connect(key,stamp)},950)}
  w.onerror=()=>w.close()
}
async function stateCheck(key:string,stamp:number){
  try{const x=await api<State>('state?code='+encodeURIComponent(key));if(stamp===generation)receive(x)}catch{}
}
async function openRoom(key:string){
  const stamp=++generation
  clearTimeout(retry);clearInterval(poll)
  if(ws){ws.onclose=null;ws.close();ws=null}
  local?.close();local=null
  state=null;code=key;zone='';chatRender='';unreadChat=0;seenChatIds.clear();toastBox?.replaceChildren();$('messages').replaceChildren();currentRoll=0;lastFX=0;lastSalute=0;removeFrame();removeBoard()
  const r=await api<State>('state?code='+encodeURIComponent(key));if(generation!==stamp)return
  history.replaceState(null,'','?stul='+encodeURIComponent(key))
  receive(r);connect(key,stamp)
  poll=window.setInterval(()=>{if(ws?.readyState!==WebSocket.OPEN)void stateCheck(key,stamp)},1400)
}
function useLocal(next:LocalGame){
  generation++;clearTimeout(retry);clearInterval(poll)
  if(ws){ws.onclose=null;ws.close();ws=null}
  local?.close();local=next
  state=null;code=next.code;zone='';currentRoll=0;lastFX=0;lastSalute=0;clearFX();removeFrame();removeBoard()
  history.replaceState(null,'','?mistni='+next.code)
  next.start()
}
async function action(op:string,at?:number, extra:object={}){
  if(!state)return
  const r=state
  if(op==='menu'&&r.phase==='pause')op='leaveDiscard'
  if(local){const result=local.act(op,at);if(result==='home')localHome();return}
  await api('action',{code:r.code,t:r.view.t,op,at,...extra})
  if(ws?.readyState!==WebSocket.OPEN)void stateCheck(r.code,generation)
}
const ask=(op:string,at?:number)=>protect(()=>action(op,at))
function landing(){
  zone='home';closeLobbyWs();top();removeFrame();removeBoard();soundTrack()
  const list=el('div','','menu-rows')
  list.append(
    btn('Hrát proti počítači',single,true),
    btn('Hrát na střídačku',passPlay),
    btn('Online stoly',protect(online))
  )
  if(!info.account)list.append(btn('Přihlásit se',()=>auth(false)),btn('Vytvořit účet',()=>auth(true)))
  else list.append(btn('Moje statistiky',accountStats),btn('Odhlásit se',protect(async()=>{await api('logout',{});await refreshHome()})))
  screen.replaceChildren(hero('Zimní stůl','Yahtzee',list,'Pět kostek, třináct kombinací a vždycky ještě jeden dobrý hod.'))
}
async function refreshHome(){
  if(!navigator.onLine)return
  try{info=await api('hello');if(!state&&zone==='home')landing()}catch{/* Network is optional for local play. */}
}
function single(){
  zone='solo'
  const select=el('select');for(const n of [1,2,3]){const o=el('option',String(n));o.value=String(n);select.append(o)}
  const start=btn('Hrát',protect(async()=>{useLocal(LocalGame.create('solo',Number(select.value),[],receive))}),true)
  const actions=block(start,btn('Zpět',landing))
  if(LocalGame.has('solo'))actions.insertBefore(btn('Pokračovat',protect(async()=>{useLocal(LocalGame.load('solo',receive))})),start)
  screen.replaceChildren(hero('Partie pro jednoho','Hra proti PC',panel(lab('Počet hráčů počítače',select),actions)))
}
function passPlay(){
  zone='pass'
  const f=el('form'), count=el('select'), names=el('div','','stack')
  for(const n of [2,3,4]){const o=el('option',String(n));o.value=String(n);count.append(o)}
  const inputs=Array.from({length:4},(_,i)=>{const a=input('Hráč '+(i+1));a.value=i===0&&info.account?info.account.name:'Hráč '+(i+1);a.required=true;a.maxLength=22;a.autocomplete='off';return a})
  const draw=()=>names.replaceChildren(...inputs.slice(0,Number(count.value)).map((a,i)=>lab('Hráč '+(i+1),a)))
  count.onchange=draw;draw()
  const submit=el('button','Hrát','primary')
  f.append(lab('Počet hráčů u zařízení',count),names,submit)
  f.onsubmit=e=>{e.preventDefault();submit.disabled=true;void(async()=>{try{useLocal(LocalGame.create('local',0,inputs.slice(0,Number(count.value)).map(x=>x.value),receive))}catch(e:any){note(e.message)}finally{submit.disabled=false}})()}
  const acts=block(btn('Zpět',landing))
  if(LocalGame.has('local'))acts.prepend(btn('Pokračovat',protect(async()=>{useLocal(LocalGame.load('local',receive))})))
  screen.replaceChildren(hero('Jedno zařízení · 2–4 hráči','Na střídačku',panel(f,acts)))
}
function auth(register:boolean){
  zone='auth'
  const f=el('form'), login=input('např. standa'), password=input('Nejméně 10 znaků','password'), name=input('Jak tě uvidí spoluhráči')
  login.name='username';login.autocomplete='username';login.autocapitalize='none';login.required=true;login.maxLength=30
  password.name='password';password.autocomplete=register?'new-password':'current-password';password.required=true;password.minLength=10;password.maxLength=128
  name.required=register;name.maxLength=22
  f.append(lab('Přihlašovací jméno',login))
  if(register)f.append(lab('Přezdívka',name))
  const submit=el('button',register?'Vytvořit účet':'Přihlásit se','primary')
  f.append(lab('Heslo',password),submit)
  f.onsubmit=e=>{e.preventDefault();submit.disabled=true;void(async()=>{try{await api(register?'register':'login',{login:login.value,password:password.value,name:name.value});info=await api('hello');if(invite)await join(invite);else await online()}catch(e:any){note(e.message)}finally{submit.disabled=false}})()}
  screen.replaceChildren(hero('Hráčský profil','Yahtzee',panel(el('h2',register?'Vytvořit účet':'Přihlášení'),f,block(btn(register?'Mám účet':'Nový účet',()=>auth(!register)),btn('Hrát jako host',single),btn('Zpět',landing)))))
}
async function join(key:string,watch=false){const r=await api('join',{code:key,watch});invite='';closeLobbyWs();await openRoom(r.code)}
function openCreateTableModal(){
  if(!info.account){auth(false);return}
  const d=el('dialog','','tv-pause-dialog')
  const n=input('Název stolu');n.maxLength=32
  const listed=el('input');listed.type='checkbox';listed.checked=true
  const jl=lab('Veřejný stůl (viditelný a otevřený i pro diváky)',listed);jl.className='checkbox'
  const createBtn=btn('Vytvořit stůl',protect(async()=>{
    const x=await api('create',{mode:'online',title:n.value,listed:listed.checked})
    d.close();closeLobbyWs();await openRoom(x.code)
  }),true)
  const p=el('section','','panel tv-create-panel')
  p.append(el('h2','Nový online stůl'),lab('Název stolu',n),jl,block(createBtn,btn('Zrušit',()=>d.close())))
  d.append(p)
  d.onclick=e=>{if(e.target===d)d.close()}
  d.addEventListener('close',()=>d.remove(),{once:true})
  document.body.append(d);d.showModal();n.focus()
}
async function online(){
  zone='online';closeLobbyWs()
  info=await api('hello')
  const roomsList=el('ul','','rooms live-rooms')
  const chatList=el('ol','','lobby-messages')
  const renderRooms=(rooms:RoomSummary[])=>{
    if(!rooms.length){roomsList.replaceChildren(el('li','Zatím tu není žádný otevřený stůl. Založ první!','muted'));return}
    roomsList.replaceChildren(...rooms.map(x=>{
      const li=el('li')
      const meta=el('div','','room-meta')
      const phaseLabel=x.phase==='lobby'?'Čekárna':x.phase==='results'?'Výsledky':'Hraje se'
      meta.append(el('strong',x.title),el('span',`${x.n}/4 · ${phaseLabel}${x.spectators?` · Diváci: ${x.spectators}`:''}`,'muted'))
      let actBtn:HTMLElement
      const roomCode=x.code
      if(x.joined&&roomCode){
        actBtn=btn('Vrátit se ke hře',protect(()=>join(roomCode,false)),true)
      }else if(x.locked||!roomCode){
        actBtn=el('span','Zamčeno','badge-locked')
      }else if(x.phase==='lobby'&&x.n+x.bots<4){
        actBtn=btn('Připojit',()=>{if(!info.account){invite=roomCode;auth(false);return}void join(roomCode,false).catch(e=>note(e.message))},true)
      }else{
        actBtn=btn('Sledovat',protect(()=>join(roomCode,true)))
      }
      li.append(meta,actBtn)
      return li
    }))
  }
  const renderLobbyChat=(msgs:ChatMsg[])=>{
    const stick=chatList.scrollHeight-chatList.scrollTop-chatList.clientHeight<50
    chatList.replaceChildren(...msgs.map(m=>{
      const li=el('li')
      if(m.at)li.append(el('span',fmtTime(m.at),'chat-time'))
      li.append(el('strong',m.n))
      if(m.guest)li.append(el('span','Host','badge-spec'))
      li.append(document.createTextNode(m.text))
      return li
    }))
    if(stick)chatList.scrollTop=chatList.scrollHeight
  }
  renderRooms(info.rooms||[])
  renderLobbyChat(info.lobbyChat||[])

  const c=input('Kód stolu');c.autocapitalize='characters';c.maxLength=6
  const codeForm=el('form','','code-join')
  codeForm.onsubmit=e=>{e.preventDefault();if(!c.value.trim())return;void join(c.value,false).catch(x=>note(x.message))}
  codeForm.append(c,el('button','Připojit kódem'))

  const topActs=el('div','','lobby-bar')
  topActs.append(btn('+ Nový stůl',openCreateTableModal,true))
  if(!info.account)topActs.append(btn('Přihlásit se',()=>auth(false)))
  topActs.append(btn('Zpět',landing))

  const leftCol=el('section','','panel lobby-col')
  leftCol.append(el('h2','Online stoly'),topActs,codeForm,roomsList)

  const rightCol=el('section','','panel lobby-chat-col')
  const chatForm=el('form','','lobby-chat-form')
  const msgInput=input('Napiš do hlavního chatu…');msgInput.maxLength=280;msgInput.required=true
  let nickInput:HTMLInputElement|null=null
  if(!info.account){
    nickInput=input('Tvoje přezdívka');nickInput.maxLength=22;nickInput.value=guestNick()
    nickInput.onchange=()=>{if(nickInput!.value.trim())localStorage.setItem('yahtzee-guest-nick',nickInput!.value.trim())}
    rightCol.append(el('h2','Hlavní chat'),lab('Přezdívka hosta',nickInput))
  }else{
    rightCol.append(el('h2','Hlavní chat'))
  }
  chatForm.append(msgInput,el('button','Poslat','primary'))
  chatForm.onsubmit=e=>{
    e.preventDefault();const val=msgInput.value
    void api('lobby-chat',{text:val,nick:nickInput?.value||guestNick()}).then(()=>{if(msgInput.value===val)msgInput.value=''}).catch(x=>note(x.message))
  }
  rightCol.append(chatList,chatForm)

  const grid=el('div','','lobby-grid')
  grid.append(leftCol,rightCol)
  screen.replaceChildren(hero('Multiplayer · Živě','Online lobby',grid))

  const u=new URL('ws',location.href);u.protocol=location.protocol==='https:'?'wss:':'ws:';u.searchParams.set('lobby','1')
  const w=new WebSocket(u);lobbyWs=w
  w.onmessage=e=>{
    if(zone!=='online')return
    const d=JSON.parse(e.data)
    if(d.type==='lobby'){renderRooms(d.rooms||[]);renderLobbyChat(d.chat||[])}
  }
  w.onclose=()=>{if(zone==='online'&&lobbyWs===w)window.setTimeout(()=>{if(zone==='online')void online()},1500)}
}
function accountStats(){
  const p=info.profile,list=el('ul','','history')
  if(p?.history)for(const x of p.history){const li=el('li');li.append(el('span',new Intl.DateTimeFormat('cs-CZ',{dateStyle:'short'}).format(x.at)+' · '+(x.online?'Online':'Proti PC')),el('b',x.total+' b · '+x.rank+'. místo'));list.append(li)}
  const g=info.hall.records, rec=el('ul','','history')
  for(const [i,x] of g.entries()){const li=el('li');li.append(el('span',(i+1)+'. '+x.n),el('b',x.s+' b'));rec.append(li)}
  screen.replaceChildren(hero('Hráčský profil','Statistiky',panel(el('h2',info.account?.name||'Hráč'),el('p',p?.g?`Partie: ${p.g} · Výhry: ${p.wins} · Rekord: ${p.b} · Průměr: ${p.a}`:'Zatím nemáš dokončenou partii.','muted'),list,el('h3','Online rekordy'),rec,block(btn('Zpět',landing)))))
}
function lobby(){
  if(!state)return
  const {code,title,view:v}=state
  let old=screen.querySelector<HTMLElement>('.lobby-room')
  if(!old){
    const left=el('section','','panel lobby-col lobby-room')
    const right=el('section','','panel lobby-chat-col')
    const chatList=el('ol','','lobby-messages room-chat-messages')
    const chatForm=el('form','','lobby-chat-form')
    const msgInput=input('Napiš spoluhráčům…');msgInput.maxLength=280;msgInput.required=true
    chatForm.append(msgInput,el('button','Poslat','primary'))
    chatForm.onsubmit=e=>{
      e.preventDefault();const val=msgInput.value
      void action('chat',undefined,{text:val,nick:guestNick()}).then(()=>{if(msgInput.value===val)msgInput.value=''}).catch(x=>note(x.message))
    }
    right.append(el('h2','Chat u stolu'),chatList,chatForm)
    const grid=el('div','','lobby-grid')
    grid.append(left,right)
    screen.replaceChildren(hero('Čekárna · 1–4 hráči',title,grid))
    old=left
    renderChatInto(chatList,state.chat)
  }
  const key=JSON.stringify([v.config,v.admin,state.spectator,v.seats.map(s=>[s.n,s.online])])
  if(old.dataset.key===key)return
  old.dataset.key=key
  const list=el('ul','','people')
  for(const s of v.seats){const li=el('li');li.append(el('strong',s.n),el('span',s.online?'Připojený':'Čeká'));list.append(li)}
  const line=el('div','','choice')
  line.append(el('span',code,'code'),btn('Zkopírovat pozvánku',protect(async()=>{await navigator.clipboard.writeText(location.href);note('Odkaz zkopírován.')})))
  const leaveBtn=btn('Odejít ze stolu',()=>{if(state?.mode==='online'&&!state.spectator)void action('leave').then(localHome).catch(e=>note(e.message));else localHome()})
  const next=panel(line,list)
  if(state.spectator){
    const acts=block(leaveBtn)
    if(info.account&&v.seats.length+(v.config?.bots??0)<4){
      acts.prepend(btn('Přisednout ke stolu',ask('sit'),true))
    }
    next.append(el('p','Sleduješ stůl jako divák.','muted'),acts)
  }else if(v.admin){
    const select=el('select');for(let i=0;i<=(v.config?.maxBots??0);i++){const o=el('option',String(i));o.value=String(i);select.append(o)}
    select.value=String(v.config?.bots??0);select.onchange=()=>void action('bots',Number(select.value)).catch(x=>note(x.message))
    const start=btn('Zahájit hru',ask('start'),true);start.disabled=v.seats.length+(v.config?.bots??0)<2
    next.append(lab('Přidat hráče počítače',select),block(start,leaveBtn))
  }else next.append(el('p','Až bude stůl připravený, hostitel spustí hru.','muted'),block(leaveBtn))
  old.replaceChildren(...next.childNodes)
}
function controller(){
  if(frame){push();return}
  nonce=crypto.randomUUID().replace(/-/g,'')
  frame=el('iframe') as HTMLIFrameElement
  frame.title='Herní stůl';frame.className='controller';frame.src='controller/index.html#'+nonce
  frame.setAttribute('sandbox','allow-scripts allow-same-origin');frame.allow='autoplay'
  if(canvasMode.matches&&state?.phase==='results'){
    const box=el('div','','tv-result');frame.classList.add('result-frame');box.append(frame);screen.replaceChildren(box)
  }else screen.replaceChildren(frame)
}
function push(){
  if(!port||!state)return
  const id=state.mode==='local'?'local':state.view.me.at>=0?'seat'+state.view.me.at:'watch'
  const viewWithOnline={...state.view,webOnline:state.mode==='online',webSpectators:state.spectators??0,webUnread:unreadChat}
  port.postMessage({type:'view',view:viewWithOnline,me:{id},lang:'cs',...(interaction?{}:{resumed:true,interaction:interaction=crypto.randomUUID().replace(/-/g,'').slice(0,24)})})
  shareSound()
}
window.addEventListener('message',e=>{
  if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin)return
  if(e.data?.yahtzeeChat){toggleChatOverlay();return}
  if(e.data?.yahtzeeLeave){leaveToOnlineLobby();return}
  if(e.data?.yahtzeeSound===nonce&&typeof e.data.enabled==='boolean'){chooseSound(e.data.enabled);return}
  if(e.data?.ready!==nonce)return
  const ch=new MessageChannel();port?.close();port=ch.port1;interaction=''
  const p=port; p.onmessage=({data:d})=>{
    if(p!==port)return
    if(d.type==='ready'||d.type==='refresh'){
      if(d.type==='refresh')interaction=''
      push();return
    }
    if(d.type!=='input'||!state)return
    const payload=d.payload
    if(!payload||typeof payload.op!=='string')return
    if(d.kind==='sample'){
      if(payload.op==='webChat'){toggleChatOverlay();return}
      if(payload.op==='webReactMenu'){openReactionPicker();return}
      if(payload.op==='webLeave'){leaveToOnlineLobby();return}
      if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(payload));return
    }
    if(d.kind!=='action')return
    if(payload.t!==state.view.t){p.postMessage({type:'reject',cmd:d.cmd,code:'stale'});return}
    void action(payload.op,payload.at).then(()=>p.postMessage({type:'ack',cmd:d.cmd}),e=>p.postMessage({type:'reject',cmd:d.cmd,code:e.message}))
  }
  frame.contentWindow!.postMessage({attach:nonce,lifecycle:1},location.origin,[ch.port2])
})
function board(){
  if(!state)return
  if(!tvBoard){
    tvBoard=new TvBoard({
      onRoll:()=>{
        if(busy)return
        busy=true;fx('cup_pick')
        void action('roll').catch(e=>{fx('reject');note(e.message)}).finally(()=>busy=false)
      },
      onHold:(i)=>{
        if(!state)return
        fx(state.view.held[i]?'release':'hold')
        void action('hold',i).catch(e=>{fx('reject');note(e.message)})
      },
      onScore:(cat)=>{
        void action('score',cat).catch(e=>{fx('reject');note(e.message)})
      },
      onPause:()=>{
        if(!state)return
        fx('select')
        if(state.spectator){leaveToOnlineLobby();return}
        if(state.phase==='pause'){void action('resume')}
        else {void action('pause');openPauseDialog()}
      },
      onToggleChat:()=>{fx('select');toggleChatOverlay()},
      onOpenReactions:()=>{fx('select');openReactionPicker()},
      onInspectSeat:(i)=>{fx('select');seatDetail.inspect(i)},
      onShake:(x,y,q)=>{
        if(!state)return
        const now=performance.now()
        if(q>0.25&&now-lastRattle>170){lastRattle=now;fx('cup_rattle')}
        if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({op:'shake',t:state.view.t,x,y,q}))
      },
      onFocusSound:()=>fx('select'),
    })
    screen.replaceChildren(tvBoard.root)
  }
  tvBoard.update(state.view,state.phase==='pause',{online:state.mode==='online',spectator:state.spectator,spectators:state.spectators,unreadChat})
  seatDetail.refresh(state.view)
}
function renderRoom(){
  if(!state)return
  const next=state.phase==='lobby'?'lobby':canvasMode.matches&&state.phase!=='results'?'board':'controller'
  if(zone!==next){removeFrame();removeBoard();screen.replaceChildren();zone=next}
  if(next==='lobby')lobby()
  else if(next==='board')board()
  else controller()
}
$('audio').onclick=()=>{chooseSound(!sound)}
$('home').onclick=()=>$('exit').hidden?landing():$('exit').click()
$('exit').onclick=()=>{
  if(!state)return
  if(state.phase==='lobby'){if(state.mode==='online')void action('leave').then(localHome).catch(e=>note(e.message));else localHome();return}
  openPauseDialog()
}
$('conversation').onclick=toggleChatOverlay
$('chat-close').onclick=()=>$('chat').hidden=true
document.addEventListener('pointerdown',e=>{
  if(reactPicker&&performance.now()-reactOpenedAt>250&&!reactPicker.contains(e.target as Node))closeReactionPicker()
  const c=$('chat')
  if(c.hidden||performance.now()-chatOpenedAt<250)return
  if(c.contains(e.target as Node))return
  if((e.target as HTMLElement)?.closest?.('.tv-hit'))return
  c.hidden=true
})
$<HTMLFormElement>('chat-form').onsubmit=e=>{
  e.preventDefault();const x=$<HTMLInputElement>('chat-text'), val=x.value
  void action('chat',undefined,{text:val,nick:guestNick()}).then(()=>{if(x.value===val)x.value=''}).catch(e=>note(e.message))
}
canvasMode.addEventListener('change',()=>{if(state)renderRoom()})
soundTrack()
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('chat').hidden){e.preventDefault();$('chat').hidden=true;return}
  if(e.key==='Escape'&&zone==='board'&&state){
    e.preventDefault()
    if(state.phase==='pause'){document.querySelector('dialog.tv-pause-dialog')?.remove();void action('resume')}
    else if(state.view.admin&&!state.view.roll){void action('pause');openPauseDialog()}
  }
})
void(async()=>{
  const params=new URLSearchParams(location.search)
  const mode=params.get('mistni')
  if(isLocalMode(mode)){
    try{useLocal(LocalGame.load(mode,receive));return}catch{history.replaceState(null,'',location.pathname)}
  }
  const key=params.get('stul')
  if(!key||!/^[A-Z2-9]{6}$/.test(key)){landing();void refreshHome();return}
  try{
    info=await api('hello')
    try{await openRoom(key);return}catch{}
    invite=key
    if(info.account){try{await join(key);return}catch(e:any){note(e.message)}}else{auth(false);return}
  }catch{note('offline')}
  landing()
})()

document.addEventListener('visibilitychange',()=>{
  if(document.hidden)return
  interaction=''
  if(local)receive(local.snapshot())
  else if(code)void stateCheck(code,generation)
  push()
})
