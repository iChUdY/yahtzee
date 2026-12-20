// The die's solid body, ported from TvCube.kt. Camera space: x right, y up, z to the viewer; the canvas's y
// points down, so only the projection flips it. Sizes are in edges of the cube.

/** The key light (unit length) and the enamel under it: [facing] is the cosine to the light, [tone] the grey there. */
export class Light {
  constructor(readonly x:number,readonly y:number,readonly z:number,private facings:number[],private tones:number[]){}
  get shade(){return this.tones[0]}
  get glint(){return this.tones[this.tones.length-1]}
  tone(c:number){return between(this.facings,this.tones,c)}
  facing(t:number){return between(this.tones,this.facings,t)}
  /** Dice lying on the felt: the lamp hangs above the table, so the side near the viewer stays dark. */
  static TABLE=new Light(-.15,.262,.953,[-.5,0,1],[38,55,241])
  /** Dice standing in the room: the front is the brightest, the top and the sides stay light. */
  static ROOM=new Light(-.221,.251,.943,[-.5,0,.3,.55,.8,.9,1],[84,132,170,206,240,248,255])
}
function between(from:number[],to:number[],value:number){
  let i=1
  while(i<from.length-1&&value>from[i])i++
  const k=Math.max(0,Math.min(1,(value-from[i-1])/(from[i]-from[i-1])))
  return to[i-1]+(to[i]-to[i-1])*k
}

/** The three local axes of the cube in camera space: x[i], y[i], z[i] belong to axis i. */
export type Basis={x:number[];y:number[];z:number[]}

/** The camera's distance from the centre and the radius of the rounded edges. */
export const CAMERA=6.4, BEVEL=.12
const N=48
const COS=[...Array(N).keys()].map(k=>Math.cos(k*2*Math.PI/N)), SIN=[...Array(N).keys()].map(k=>Math.sin(k*2*Math.PI/N))
// The ivory of the enamel at full light.
const IVORY=[1,.988,.949]

/**
 * A rounded cube as one solid body. The tone depends only on where the surface faces, so every tone step is
 * one closed outline around the whole body. Nested from the shade to the glint, they round the edges and
 * leave no seam between the faces.
 */
export class Body {
  // Per corner: the centre of its rounding, the unit direction to the camera and the sine of its horizon.
  private corners=new Float64Array(8*7)
  private axes:Basis={x:[1,0,0],y:[0,1,0],z:[0,0,1]}
  private side=0
  private started=false
  private c!:CanvasRenderingContext2D
  // The sampled normal and the corner it belongs to: one bit per positive local axis.
  private nx=0;private ny=0;private nz=0;private corner=0
  constructor(private light:Light){}

  /** [fine] for a picture that stays: shades too small to tell apart. [side] is the edge in canvas units. */
  draw(c:CanvasRenderingContext2D,axes:Basis,side:number,pixels:number,fine:boolean){
    this.turn(axes)
    this.c=c
    this.side=side
    const l=this.light
    this.outline(0,0,1,0,true)
    this.fill(l.shade)
    // In motion about one step per pixel of the rounded edge.
    const steps=fine?56:Math.max(8,Math.min(14,Math.floor(BEVEL*side*pixels)))
    const step=(l.glint-l.shade)/steps
    for(let k=1;k<=steps;k++){
      const tone=l.shade+step*k
      this.outline(l.x,l.y,l.z,l.facing(tone-step*.5),false)
      this.fill(tone)
    }
  }

  /** How far the body reaches below (or above) its centre, as a share of its edge. */
  reach(axes:Basis,below:boolean){
    this.turn(axes)
    const k=this.corners
    let far=0
    for(let i=0;i<k.length;i+=7){
      const up=k[i+1]*CAMERA/(CAMERA-k[i+2])
      far=Math.max(far,(below?-up:up)+BEVEL*CAMERA/(CAMERA-k[i+2]))
    }
    return far
  }

  private fill(tone:number){
    this.c.fillStyle=`rgb(${IVORY.map(q=>Math.round(tone*q)).join(',')})`
    this.c.fill()
  }

  private turn(axes:Basis){
    this.axes=axes
    for(let o=0;o<8;o++){
      let x=0,y=0,z=0
      for(let i=0;i<3;i++){
        const s=o>>i&1?.5-BEVEL:BEVEL-.5
        x+=axes.x[i]*s;y+=axes.y[i]*s;z+=axes.z[i]*s
      }
      const d=Math.hypot(x,y,CAMERA-z), i=o*7, k=this.corners
      k[i]=x;k[i+1]=y;k[i+2]=z
      k[i+3]=-x/d;k[i+4]=-y/d;k[i+5]=(CAMERA-z)/d
      k[i+6]=BEVEL/d
    }
  }

  /**
   * The line where the surface meets the direction (dx, dy, dz) at the cosine c. Behind the horizon it
   * follows the silhouette; with [horizon] the whole line does. Each straight edge of the body is crossed exactly.
   */
  private outline(dx:number,dy:number,dz:number,c:number,horizon:boolean){
    const a=this.axes, flat=Math.hypot(dx,dy)
    const ux=flat>.001?dy/flat:1, uy=flat>.001?-dx/flat:0
    const s=Math.sqrt(Math.max(0,1-c*c))
    this.c.beginPath()
    this.started=false
    this.sample(N-1,dx,dy,dz,c,s,ux,uy,horizon)
    for(let k=0;k<N;k++){
      const ax=this.nx,ay=this.ny,az=this.nz
      let at=this.corner
      this.sample(k,dx,dy,dz,c,s,ux,uy,horizon)
      while(at!==this.corner){
        let first=2,axis=0
        for(let i=0;i<3;i++)if((at^this.corner)>>i&1){
          const p=Math.abs(ax*a.x[i]+ay*a.y[i]+az*a.z[i])
          const q=Math.abs(this.nx*a.x[i]+this.ny*a.y[i]+this.nz*a.z[i])
          const t=p+q>0?p/(p+q):0
          if(t<first){first=t;axis=i}
        }
        const x=ax+(this.nx-ax)*first,y=ay+(this.ny-ay)*first,z=az+(this.nz-az)*first
        const l=Math.hypot(x,y,z)
        this.point(x/l,y/l,z/l,at)
        at^=1<<axis
        this.point(x/l,y/l,z/l,at)
      }
      this.point(this.nx,this.ny,this.nz,this.corner)
    }
    this.c.closePath()
  }

  private sample(k:number,dx:number,dy:number,dz:number,c:number,s:number,ux:number,uy:number,horizon:boolean){
    // The second axis across the direction is d × u; u has no depth.
    const a=COS[k]*s,b=SIN[k]*s
    const x=dx*c+ux*a-dz*uy*b, y=dy*c+uy*a+dz*ux*b, z=dz*c+(dx*uy-dy*ux)*b
    this.corner=this.cornerOf(x,y,z)
    this.slide(x,y,z,horizon)
    const moved=this.cornerOf(this.nx,this.ny,this.nz)
    if(moved!==this.corner){this.corner=moved;this.slide(x,y,z,horizon)}
  }

  private cornerOf(x:number,y:number,z:number){
    const a=this.axes
    let o=0
    for(let i=0;i<3;i++)if(x*a.x[i]+y*a.y[i]+z*a.z[i]>=0)o|=1<<i
    return o
  }

  /** A normal the camera cannot see moves to the nearest one on the horizon of its corner. */
  private slide(x:number,y:number,z:number,horizon:boolean){
    const k=this.corners,i=this.corner*7
    const cx=k[i+3],cy=k[i+4],cz=k[i+5],t=k[i+6]
    const q=x*cx+y*cy+z*cz
    if(!horizon&&q>=t){this.nx=x;this.ny=y;this.nz=z;return}
    const mx=x-cx*q,my=y-cy*q,mz=z-cz*q
    const w=Math.sqrt(1-t*t)/Math.max(1e-6,Math.hypot(mx,my,mz))
    this.nx=mx*w+cx*t;this.ny=my*w+cy*t;this.nz=mz*w+cz*t
  }

  private point(x:number,y:number,z:number,o:number){
    const k=this.corners,i=o*7
    const scale=this.side*CAMERA/(CAMERA-k[i+2]-BEVEL*z)
    const px=(k[i]+BEVEL*x)*scale, py=-(k[i+1]+BEVEL*y)*scale
    if(this.started)this.c.lineTo(px,py);else this.c.moveTo(px,py)
    this.started=true
  }
}
