import compiled from '@yahtzee/engine'
import type {Fin, Hall, View} from '../public/controller-src/model'

type Action = 'roll'|'hold'|'score'|'mask'
type Mode = 'solo'|'local'
type Player = {n:string;c:number;bot:boolean}
type Board = {
  rev:number;active:number;round:number;rolls:number;dice:number[];mask:number;
  canRoll:boolean;canHold:boolean;bonus:number;five:boolean;fives:number;finished:boolean;
  points:(number|null)[];cards:Pick<View['seats'][number],'scores'|'upper'|'lower'|'bonus'|'joker'|'total'>[];
  rank?:Fin['rank'];titles?:Fin['titles'];stats?:Fin['stats'];
}
type Game = {state():string;save():string;load(value:string):void;move(seat:number,revision:number,op:Action,index:number):boolean;bot():string}
const KotlinGame: new(players:number,seed:string)=>Game=compiled.Game
const colours=[0x4681b1,0xc96b55,0x56917e,0xa27dba]
const noPoints=()=>Array<number|null>(13).fill(null)
const held=(mask:number)=>Array.from({length:5},(_,i)=>!!(mask&(1<<i)))
const random=(size:number)=>crypto.getRandomValues(new Uint8Array(size))
const uuid=()=>Array.from(random(16),x=>x.toString(16).padStart(2,'0')).join('')
const seed=()=>new DataView(random(8).buffer).getBigInt64(0,true).toString()
const animationSeed=()=>new DataView(random(4).buffer).getUint32(0,true)%2147483647
const slot=(mode:Mode)=>'yahtzee-offline-v1-'+mode
const recordsKey='yahtzee-offline-hall-v1'
export const isLocalMode=(x:unknown):x is Mode=>x==='solo'||x==='local'
const write=(k:string,v:unknown)=>localStorage.setItem(k,JSON.stringify(v))
const read=(k:string)=>JSON.parse(localStorage.getItem(k)||'null')
const readHall=():Hall=>{try{return read(recordsKey)||{records:[],players:[]}}catch{return {records:[],players:[]}}}
type Roll=Omit<NonNullable<View['roll']>,'age'>&{began:number}
type Award=Omit<NonNullable<View['award']>,'age'>&{began:number}
type Salute=Omit<NonNullable<View['salute']>,'age'>&{began:number}
type Save={v:1;mode:Mode;players:Player[];phase:'play'|'pause'|'results';id:string;counter:number;
   game:string;roll:Roll|null;award:Award|null;salute?:Salute|null;end:number|null;rec:(number|null)[]}
export type LocalState={code:Mode;mode:Mode;title:string;phase:'play'|'pause'|'results';chat:[];view:View}
function label(value:string){return value.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().slice(0,22)}

export class LocalGame {
  static has(mode:Mode){return localStorage.getItem(slot(mode))!==null}
  static create(mode:Mode,bots:number,people:string[],onState:(v:LocalState)=>void){
    const labels=people.map(label)
    if(mode==='local'&&(labels.length<2||labels.length>4||labels.some(x=>!x)||
       new Set(labels.map(x=>x.toLocaleLowerCase())).size!==labels.length))throw Error('names')
    const names=mode==='solo'?['Host',...Array.from({length:Math.max(1,Math.min(3,bots|0))},(_,i)=>'Počítač '+(i+1))]:labels
    const players=names.map((n,i)=>({n,c:colours[i],bot:mode==='solo'&&i>0}))
    const game=new KotlinGame(players.length,seed())
    return new LocalGame({v:1,mode,players,phase:'play',id:uuid(),counter:0,game:game.save(),roll:null,award:null,end:null,rec:[]},game,onState)
  }
  static load(mode:Mode,onState:(v:LocalState)=>void){
    try{
      const data:Save=read(slot(mode))
      if(!data||data.v!==1||data.mode!==mode||!Array.isArray(data.players)||data.players.length<2||data.players.length>4)throw Error('room')
      const game=new KotlinGame(data.players.length,'0')
      game.load(data.game)
      if(data.roll&&Date.now()>=data.roll.began+data.roll.ms)data.roll=null
      // A fresh tab uses the saved board, not the previous presentation event.
      data.salute=null;data.award=null
      // An interrupted results screen opens in its settled state.
      if(data.end!==null)data.end=Math.min(data.end,Date.now()-9500)
      return new LocalGame(data,game,onState)
    }catch{throw Error('room')}
  }
  private closed=false
  private timer=0
  private token=uuid()
  private constructor(private data:Save,private game:Game,private onState:(v:LocalState)=>void){}
  get code(){return this.data.mode}
  close(){this.closed=true;clearTimeout(this.timer)}
  discard(){this.close();localStorage.removeItem(slot(this.code))}
  private board() {return JSON.parse(this.game.state()) as Board}
  start(){this.emit()}
  private emit(){
    const d=this.data
    d.game=this.game.save()
    write(slot(d.mode),d)
    this.onState(this.snapshot())
    this.schedule()
  }
  snapshot():LocalState{
    const d=this.data,m=this.board(), now=Date.now(), at=d.mode==='local'?m.active:0
    const show=d.phase==='play'&&!d.roll&&!m.finished
    const active=show&&!d.players[m.active].bot
    const points=show?m.points:noPoints()
    const seats=d.players.map((p,i)=>({...p,...m.cards[i],online:true}))
    const view:View={
      s:d.phase==='results'?'play':d.phase,t:this.token,localGame:true,round:m.round,a:m.finished?-1:m.active,dice:m.dice,
      held:held(m.mask),rolls:m.rolls,seats,admin:true,scorePreview:points,rollBonus:show?m.bonus:0,
      me:{at,active,canRoll:active&&m.canRoll,canHold:active&&m.canHold,bonus:active?m.bonus:0,eligible:active?points:noPoints()},
      ...(d.roll?{roll:{...d.roll,age:Math.max(0,Math.min(d.roll.ms,now-d.roll.began))}}:{}),
      ...(d.salute&&now-d.salute.began<d.salute.ms?{salute:{...d.salute,age:now-d.salute.began}}:{}),
      ...(d.award&&now-d.award.began<1600?{award:{...d.award,age:now-d.award.began}}:{})
    }
    if(d.end!==null&&m.finished&&m.rank&&m.titles&&m.stats){
      view.fin={id:d.id,ms:9500,age:Math.min(9500,now-d.end),rank:m.rank,titles:m.titles,stats:m.stats,rec:d.rec}
      view.podium=true;view.hall=readHall()
    }
    return {code:d.mode,mode:d.mode,title:'Místní hra',phase:d.phase,chat:[],view}
  }
  act(op:string,at?:number){
    if(this.closed)throw Error('room')
    const d=this.data, m=this.board()
    if(op==='roll'||op==='score'||op==='hold'){
      if(d.phase!=='play'||d.roll||d.players[m.active].bot)throw Error('move')
      this.move(op,at)
      return 'active'
    }
    if((op==='pause'||op==='pauseGame')&&d.phase==='play'&&!d.roll)d.phase='pause'
    else if(op==='resume'&&d.phase==='pause')d.phase='play'
    else if(op==='skip'&&d.phase==='results')d.end=Date.now()-9500
    else if(op==='rematch'&&d.phase==='results'){
      this.game=new KotlinGame(d.players.length,seed())
      d.phase='play';d.id=uuid();d.roll=null;d.award=null;d.salute=null;d.end=null;d.rec=[]
    }else if((op==='menu'&&d.phase==='results')||(op==='leaveSaved'&&d.phase==='pause')){this.close();return 'home'}
    else if(op==='discard'||op==='leaveDiscard'){this.discard();return 'home'}
    else throw Error('move')
    this.token=uuid();this.emit();return 'active'
  }
  private move(op:Action,at=-1){
    const before=this.board(), d=this.data
    if(!this.game.move(before.active,before.rev,op,at))throw Error('move')
    const after=this.board()
    if(op==='roll'){
      d.salute=null
      d.roll={id:++d.counter,seed:animationSeed(),from:before.dice,to:after.dice,held:held(before.mask),ms:1100,began:Date.now()}
    }
    if(op==='score'){
      d.salute=null
      d.award={id:++d.counter,seat:before.active,row:at,pts:before.points[at]??0,bonus:before.bonus,upper:after.cards[before.active].bonus-before.cards[before.active].bonus,began:Date.now()}
      if(after.finished){d.phase='results';d.end=Date.now()+800;this.record(after)}
    }
    this.token=uuid();this.emit()
  }
  private record(m:Board) {
    const d=this.data, h=readHall(), at=Date.now()
    const newRecords=d.players.map((p,i)=>p.bot?null:{id:d.id+':'+i,n:p.n,c:p.c,s:m.cards[i].total,at})
    h.records=[...h.records,...newRecords.flatMap(x=>x?[x]:[])].sort((a,b)=>b.s-a.s||a.at-b.at).slice(0,10)
    d.rec=newRecords.map(x=>x?((h.records.findIndex(y=>y.id===x.id)+1)||null):null)
    d.players.forEach((p,i)=>{
      if(p.bot)return
      const id='device:'+p.n.toLowerCase(), score=m.cards[i].total
      let record=h.players.find(x=>x.id===id)
      if(!record){record={id,n:p.n,c:p.c,g:0,b:0,a:0,l:null,t:{}};h.players.push(record)}
      record.a=(record.a*record.g+score)/(record.g+1);record.g++;record.b=Math.max(score,record.b)
      const title=m.titles?.[i]; if(title?.ok)record.t[title.id]=(record.t[title.id]||0)+1
    })
    h.players.sort((a,b)=>b.b-a.b);h.players=h.players.slice(0,100)
    write(recordsKey,h)
  }
  private schedule(){
    clearTimeout(this.timer)
    const d=this.data
    if(this.closed||d.phase!=='play')return
    if(d.roll){
      this.timer=window.setTimeout(()=>{
        const id=d.roll?.id
        d.roll=null
        const m=this.board()
        if(id&&m.five){
          const count=Math.max(1,m.fives||1), tier=Math.min(3,count)
          d.salute={id,count,tier,ms:1750+650*tier,began:Date.now()}
        }
        this.token=uuid();this.emit()
      },Math.max(0,d.roll.began+d.roll.ms-Date.now()))
    }else if(d.players[this.board().active].bot){
      this.timer=window.setTimeout(()=>{
        const m=this.board()
        if(!m.rolls){this.move('roll');return}
        const choice=JSON.parse(this.game.bot()) as {row:number;mask:number}
        if(choice.row>=0){this.move('score',choice.row);return}
        if(choice.mask!==m.mask&&!this.game.move(m.active,m.rev,'mask',choice.mask))throw Error('move')
        this.move('roll')
      },Math.max(510,d.salute?d.salute.ms+d.salute.began-Date.now()+250:0))
    }
  }
}
