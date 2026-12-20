export type Seat = {
  n:string; c:number; bot:boolean; online:boolean; avatar?:string
  scores:(number|null)[]; upper:number; lower:number; bonus:number; joker:number; total:number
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
  phase?:string;podium?:boolean
  award?:{id:number;seat:number;row:number;pts:number;bonus:number;age?:number}
  roll?:Roll; shake?:{q:number;id:number}; admin:boolean; res?:{winner:number[],seconds:number}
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
export function avatar(seat:Seat) {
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
