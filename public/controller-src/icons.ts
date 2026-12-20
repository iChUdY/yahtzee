const paths={
  back:'M19 12H5m7-7-7 7 7 7',
  home:'m3 10 9-7 9 7v11h-6v-7H9v7H3z',
  log_out:'M10 17l5-5-5-5m5 5H3m9-8h8v16h-8',
  volume:'M3 9h4l5-4v14l-5-4H3zm12 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12',
  qr:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h3v3h-3zm7 0v7h-7v-1',
  info:'M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z',
  save:'M5 19V5h12l2 2v12zm3 0v-6h8v6M8 5v4h7V5',
  trash:'M4 7h16M9 7V4h6v3m2 0-1 13H8L7 7m3 3v6m4-6v6',
  setup:'M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4',
  play:'m8 5 11 7-11 7z',
  repeat:'M20 11a8 8 0 1 0-1 6m1-12v6h-6',
  remote:'M8 3h8v18H8zm2 5h4m-2-2v4m0 5h.01m0 3h.01',
  star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9z',
  plus:'M5 12h14M12 5v14',
  minus:'M5 12h14',
  close:'m6 6 12 12M18 6 6 18',
  forward:'m9 5 7 7-7 7',
} as const
const ns='http://www.w3.org/2000/svg'
/** A decorative 24-unit line drawing inside a span of the given class. */
export function glyph(cls:string,shapes:readonly string[],width:number) {
  const holder=document.createElement('span')
  holder.className=cls
  holder.setAttribute('aria-hidden','true')
  const icon=document.createElementNS(ns,'svg')
  icon.setAttribute('viewBox','0 0 24 24')
  icon.setAttribute('fill','none')
  icon.setAttribute('stroke','currentColor')
  icon.setAttribute('stroke-width',String(width))
  icon.setAttribute('stroke-linecap','round')
  icon.setAttribute('stroke-linejoin','round')
  icon.setAttribute('focusable','false')
  for(const shape of shapes){
    const line=document.createElementNS(ns,'path')
    line.setAttribute('d',shape)
    icon.append(line)
  }
  holder.append(icon)
  return holder
}
export function menuIcon(name:string) {
  return glyph('phone-menu-icon',[Object.prototype.hasOwnProperty.call(paths,name)?paths[name as keyof typeof paths]:paths.info],1.75)
}
