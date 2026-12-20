/** A player's face: a picture only while connected, otherwise the initial in the player's colour. */
export type Person = {n:string; c:number; avatar?:string; st?:TitleId}
export type Seat = Person & {
  bot:boolean; online:boolean
  scores:(number|null)[]; upper:number; lower:number; bonus:number; joker:number; total:number
}
export type TitleId = 'luck'|'unlucky'|'yahtzee'|'upper'|'straights'|'frugal'|'persistent'|'bigturn'
/** The finished match and the TV's clock: [age] runs from −800 (the last score settles) to [ms] (rest). */
export type Fin = {
  id:string; ms:number; age:number; rank:number[]
  titles:{id:TitleId;ok:boolean;v:number}[]
  stats:{rolls:number;turns:number;yz:number;zeros:number;best:number;first:number;luck:number|null}[]
  rec:(number|null)[]
}
export type Hall = {
  records:(Person&{id:string;s:number;at:number})[]
  players:(Person&{id:string;g:number;b:number;a:number;l:number|null;t:Partial<Record<TitleId,number>>})[]
}
export type Roll = {
  id:number; seed:number; from:number[]; to:number[]; held:boolean[]; ms:number; age:number
}
export type View = {
  phoneMenu?: import("@milionar/game-sdk/phone-menu").PhoneMenuModel
  phonePause?: boolean
  s:'menu'|'setup'|'play'|'pause'|'results'
  t:string; round:number; a:number; dice:number[]; held:boolean[]; rolls:number; seats:Seat[]
  scorePreview?:(number|null)[]
  me:{at:number; active:boolean; canRoll:boolean; canHold:boolean; bonus:number; eligible:(number|null)[]}
  config?:{remote:boolean;bots:number;connected:number;cap:number;saved?:boolean;ready?:boolean;remoteRequired?:boolean;maxBots?:number}
  podium?:boolean; fin?:Fin; hall?:Hall
  award?:{id:number;seat:number;row:number;pts:number;bonus:number;age?:number}
  roll?:Roll; shake?:{q:number;id:number}; admin:boolean
}
export const order = [0,1,2,3,4,5,6,7,8,9,10,12,11]
export const lowMotion = matchMedia('(prefers-reduced-motion: reduce)')
export const colour = (n:number) => '#' + (n & 0xffffff).toString(16).padStart(6,'0')
export function el<T extends keyof HTMLElementTagNameMap>(tag:T, cls='', txt='') {
  const node=document.createElement(tag)
  node.className=cls
  if (txt) node.textContent=txt
  return node
}
export function button(cls:string, txt:string, callback:()=>void) {
  const b=el('button', cls, txt)
  b.type='button'
  b.onclick=callback
  return b
}
export function avatar(seat:Person) {
  const face=el('span','avatar',Array.from(seat.n.trim())[0]?.toLocaleUpperCase()||'•')
  face.style.setProperty('--seat',colour(seat.c))
  face.setAttribute('aria-hidden','true')
  if(seat.avatar && /^\/gc\/v1\/avatar\/[a-f0-9]{18}\.jpg$/.test(seat.avatar)){
    const img=el('img')
    img.alt=''
    img.onerror=()=>img.remove()
    img.src=seat.avatar
    face.append(img)
  }
  return face
}
