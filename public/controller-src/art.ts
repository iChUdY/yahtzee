import { el } from './model'

// A fluted brass tumbler. The sculpture is vector geometry, not an image of the supplied footage.
const flutes=Array.from({length:9},(_,i)=>{
 const a=Math.cos(Math.PI*i/9), b=Math.cos(Math.PI*(i+1)/9)
 return `<path d="M${50+36*a} 21L${50+24*a} 88Q${50+12*(a+b)} 91 ${50+24*b} 88L${50+36*b} 21Z" fill="url(#fold${i%3})" stroke="#572000" stroke-opacity=".4"/>`
}).join('')
const sheen=['#d8771f','#fff5a2','#fdae23','#6b2300','#c77921','#fff29a','#e39632','#6e2b00','#ffc569']
const gradient=(id:string,v:string[],y=false)=>`<linearGradient id="${id}" x2="${y?'0':'1'}" y2="${y?'1':'0'}">${v.map((c,i)=>`<stop offset="${i/(v.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
const cupArt=`<svg viewBox="0 0 100 104" aria-hidden="true">
 <defs>${gradient('bronze',sheen)}${gradient('shine',['#ffe99f','#fff7cc','#ffc54c','#9e5708','#5f1f00'],true)}
 ${gradient('fold0',['#562000','#ffe48b','#a34500'])}${gradient('fold1',['#8a3602','#ffb433','#863004'])}
 ${gradient('fold2',['#fff7c0','#d98920','#803203'])}${gradient('hollow',['#310e00','#732700','#c3690d','#ffbf44'],true)}
 ${gradient('shine2',['#ffdf79','#ffeda3','#985305','#722000','#ffca49'])}</defs>
 <path d="M11 19 24 90Q50 104 76 90L89 19Z" fill="url(#bronze)" stroke="#4e1b09" stroke-width="2"/>
 <g opacity=".8">${flutes}</g>
 <path d="M20 32Q28 74 28 88L38 89 32 33Z" fill="#ffffdd" opacity=".34"/>
 <path d="M24 86Q48 96 76 86L76 91Q52 103 24 91Z" fill="url(#shine2)" stroke="#723602" stroke-width="1.5"/>
 <path d="M12 25Q50 48 88 25L86 32Q52 54 14 32Z" fill="url(#bronze)" stroke="#743101"/>
 <ellipse cx="50" cy="21" rx="40" ry="15" fill="url(#shine)" stroke="#672e05" stroke-width="1.5"/>
 <ellipse cx="50" cy="18" rx="40" ry="14" fill="url(#shine)" stroke="#fff4ab" stroke-width="1.8"/>
 <ellipse cx="50" cy="17" rx="34" ry="10" fill="url(#hollow)" stroke="#f79124" stroke-width="1"/>
 <path d="M20 12C40 1 77 9 81 13" fill="none" stroke="#fff7d1" stroke-width="2" opacity=".8"/>
</svg>`
export function cupImage(){
  const span=el('span','glass')
  span.innerHTML=cupArt
  return span
}
const pips=[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]]
// Keep the bevel vector paint inside the glyph; nested CSS filters on these
// disabled stamps sometimes leaked stale glyph tiles during a WKWebView roll.
const icon=(content:string)=>`<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" fill="currentColor"><g fill="#fff0b5" opacity=".8" transform="translate(0 1)">${content}</g>${content}</svg>`
/** The plate of a scoring box; a [small] one has room for a sign only. */
export function stamp(at:number,small=false){
  const front=el('span','stamp')
  front.setAttribute('aria-hidden','true')
  if(at<6)front.innerHTML=icon(pips[at].map(i=>`<circle cx="${8+i%3*12}" cy="${8+Math.floor(i/3)*12}" r="4.25"/>`).join(''))
  else if(at===8)front.innerHTML=icon('<path d="M2 17 20 1 29 9V5H35V15L39 18V24L35 21V36H5V21L2 24ZM12 30H18V21H12ZM23 30H29V21H23Z" fill-rule="evenodd"/>')
  else if(at===9||at===10)front.innerHTML=icon(`<path d="M5 29 21 13H11V6H34V29H27V19L11 35Z" transform="translate(${at===9?'3 3) scale(.8)':'0 0)'}"/>`)
  else front.textContent=at===11?small?'Y!':'Yahtzee':at===12?'?':at===6?'3×':'4×'
  return front
}

// Static woven pattern and a few irregular leather flecks. Painted once, never during a throw.
export function cloth(){
  const fabric=el('canvas','cloth')
  fabric.width=160;fabric.height=160
  const c=fabric.getContext('2d')
  if(!c)return
  let s=374
  for(let i=0;i<160*160;i++){
    s=(Math.imul(s,1664525)+1013904223)|0
    const light=s&1
    c.fillStyle=light?'#ffffdd':'#140101'
    c.globalAlpha=.008+.064*(s>>>9)/8388608
    c.fillRect(i%160,Math.floor(i/160),1,1)
  }
  document.documentElement.style.setProperty('--grain','url('+fabric.toDataURL('image/png')+')')
}
