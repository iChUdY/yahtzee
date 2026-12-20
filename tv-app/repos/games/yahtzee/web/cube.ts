// The same face axes as the TV renderer. Only the TV chooses the final face;
// the seed affects spin and position, not the value of a single die.
type Vec=[number,number,number]
type Face={normal:Vec,u:Vec,v:Vec}
const x:Vec=[1,0,0],y:Vec=[0,1,0],z:Vec=[0,0,1]
const inv=([a,b,c]:Vec):Vec=>[-a,-b,-c]
const faces:Face[]=[
  {normal:z,u:x,v:y},{normal:y,u:x,v:inv(z)},{normal:x,u:inv(z),v:y},
  {normal:inv(x),u:z,v:y},{normal:inv(y),u:x,v:z},{normal:inv(z),u:inv(x),v:y},
]
const values=[1,2,3,4,5,6]
const patterns=[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]]
const half=Math.PI*.5
const spinX=(v:Vec,a:number):Vec=>[v[0],v[1]*Math.cos(a)-v[2]*Math.sin(a),v[1]*Math.sin(a)+v[2]*Math.cos(a)]
const spinY=(v:Vec,a:number):Vec=>[v[0]*Math.cos(a)+v[2]*Math.sin(a),v[1],v[2]*Math.cos(a)-v[0]*Math.sin(a)]
const spinZ=(v:Vec,a:number):Vec=>[v[0]*Math.cos(a)-v[1]*Math.sin(a),v[0]*Math.sin(a)+v[1]*Math.cos(a),v[2]]
const setX=[0,half,0,0,-half,Math.PI],setY=[0,0,-half,half,0,0]
export function vary(seed:number,i:number){
  let x = Math.imul((seed|0) ^ Math.imul(i+1, 0x9e3779b9), 0x7feb352d)
  x = Math.imul(x ^ x>>>16,0x846ca68b)
  return ((x ^ x>>>16)>>>0)/4294967296
}
function rounded(c:CanvasRenderingContext2D,r:number) {
  c.beginPath()
  c.moveTo(-1+r,-1)
  c.arcTo(1,-1,1,1,r)
  c.arcTo(1,1,-1,1,r)
  c.arcTo(-1,1,-1,-1,r)
  c.arcTo(-1,-1,1,-1,r)
  c.closePath()
}
function pip(c:CanvasRenderingContext2D, cx:number,cy:number,light:number) {
  c.beginPath();c.arc(cx,cy+.026,.15,0,Math.PI*2);c.fillStyle='rgba(255,255,255,.55)';c.fill()
  c.beginPath();c.arc(cx,cy,.144,0,Math.PI*2)
  const p=c.createRadialGradient(cx+.07,cy+.07,0,cx+.015,cy+.015,.154)
  p.addColorStop(0,light>.74?'#454034':'#2e2a25')
  p.addColorStop(.74,'#18120e');p.addColorStop(1,'#080703')
  c.fillStyle=p;c.fill()
}
export function renderCube(c:CanvasRenderingContext2D,value:number,cx:number,cy:number,side:number,
  pitch:number, yaw:number, zAngle:number, lift:number, highlighted:boolean) {
  if(!values.includes(value)||side<=.2)return
  const transform=(v:Vec)=>spinZ(spinY(spinX(spinY(spinX(v,setX[value-1]),setY[value-1]),pitch),yaw),zAngle)
  c.save()
  c.translate(cx,cy)
  const k=side*.5
  c.scale(k,k)
  c.save()
  c.translate(.1+.22*lift,.19+.42*lift)
  c.rotate(zAngle)
  c.scale(1.05+lift*.38,1.08+lift*.33)
  const sh=c.createRadialGradient(0,.15,.4,0,.15,1.7)
  sh.addColorStop(0,'rgba(22,0,4,.72)');sh.addColorStop(1,'rgba(22,0,4,0)')
  c.fillStyle=sh;c.fillRect(-1.85,-1.85,3.7,3.9)
  c.restore()
  if(highlighted){
    const glow=c.createRadialGradient(0,0,.55,0,0,1.53)
    glow.addColorStop(0,'#ffd679a6');glow.addColorStop(1,'#ffb53b00')
    c.fillStyle=glow;c.fillRect(-1.6,-1.6,3.2,3.2)
  }
  const visible=faces.map((face,i)=>({n:transform(face.normal),i})).filter(f=>f.n[2]>.004).sort((a,b)=>a.n[2]-b.n[2])
  // A rounded silhouette underneath fills hairline gaps between foreshortened faces.
  const corners:Vec[]=[]
  for(const a of [-1,1])for(const b of [-1,1])for(const d of [-1,1]){
    const p=transform([a,b,d])
    if(visible.some(f=>f.n[2]>0&&(faces[f.i].normal[0]*a+faces[f.i].normal[1]*b+faces[f.i].normal[2]*d)===1))corners.push(p)
  }
  corners.sort((a,b)=>Math.atan2(a[1],a[0])-Math.atan2(b[1],b[0]))
  c.beginPath()
  for(const [a,b] of corners)c.lineTo(a*.929,b*.929)
  c.closePath();c.lineJoin='round';c.lineWidth=.14;c.strokeStyle='#928980';c.stroke();c.fillStyle='#b9b4b1';c.fill()
  for(const {n,i} of visible) {
    const f=faces[i],u=transform(f.u),v=transform(f.v)
    const light=Math.max(.27,Math.min(1,.40+n[2]*.63-n[1]*.23-n[0]*.15))
    const rgb=(offset:number)=>'rgb('+[255,252,242].map(q=>Math.min(255,Math.round(q*light)+offset)).join(',')+')'
    c.save()
    c.transform(u[0],u[1],v[0],v[1],n[0],n[1])
    rounded(c,.16);c.fillStyle=rgb(-39);c.fill()
    c.scale(.966,.966)
    rounded(c,.14)
    const sideTone=c.createLinearGradient(-1,-1,.85,1)
    sideTone.addColorStop(0,rgb(3));sideTone.addColorStop(.5,rgb(13));sideTone.addColorStop(1,rgb(-18))
    c.fillStyle=sideTone;c.fill()
    c.strokeStyle='rgba(255,253,231,.55)';c.lineWidth=.029;c.stroke()
    for(const dot of patterns[i])pip(c,(dot%3-1)*.605,(Math.floor(dot/3)-1)*.59,light)
    c.restore()
  }
  c.restore()
}
