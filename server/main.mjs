import {shareMetadata} from '../lib/share-metadata.mjs';
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {WebSocketServer} from 'ws';
import {randomBytes, randomInt, randomUUID, createHash, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync, createReadStream, statSync, readFileSync} from 'node:fs';
import {resolve, extname, sep} from 'node:path';
import {Game} from '../dist/engine.mjs';

const data=resolve(process.env.YAHTZEE_DATA_DIR||'data'), publicDir=resolve('dist/site');
mkdirSync(data,{recursive:true,mode:0o700});
const db=new DatabaseSync(resolve(data,'yahtzee.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, name TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, uid TEXT, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, payload TEXT NOT NULL, touched INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS scores(match TEXT NOT NULL, uid TEXT NOT NULL, name TEXT NOT NULL, total INTEGER NOT NULL, rank INTEGER NOT NULL,
    online INTEGER NOT NULL, at INTEGER NOT NULL, detail TEXT NOT NULL, award TEXT NOT NULL, PRIMARY KEY(match,uid));
CREATE TABLE IF NOT EXISTS lobby_chat(id TEXT PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, guest INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS scores_user ON scores(uid,at);
CREATE INDEX IF NOT EXISTS scores_best ON scores(online,total DESC,at);
`);
const quick=process.env.NODE_ENV==='test'&&!process.env.YAHTZEE_PUBLIC_URL;
const now=()=>Date.now(), q=(s,...a)=>db.prepare(s).all(...a), row=(s,...a)=>db.prepare(s).get(...a), run=(s,...a)=>db.prepare(s).run(...a);
const digest=x=>createHash('sha256').update(x).digest('hex');
const crypt=promisify(scrypt), levels=[0x4681b1,0xc96b55,0x56917e,0xa27dba];
const trustProxy=process.env.YAHTZEE_TRUST_LOCAL_PROXY==='1';
function clientIP(req){
  const peer=req.socket.remoteAddress||'unknown';
  const loopback=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer);
  return trustProxy&&loopback&&typeof req.headers['x-real-ip']==='string'?req.headers['x-real-ip'].slice(0,64):peer;
}
const rooms=new Map(), listeners=new Map(), lobbyListeners=new Set(), rates=new Map(), disconnectTimers=new Map(), voteTimers=new Map();
const publicURL=process.env.YAHTZEE_PUBLIC_URL?new URL(process.env.YAHTZEE_PUBLIC_URL):null;
if(publicURL&&(!['http:','https:'].includes(publicURL.protocol)||publicURL.username||publicURL.password||publicURL.search||publicURL.hash))throw new Error('YAHTZEE_PUBLIC_URL must be an HTTP(S) URL without credentials, query, or fragment');
const release=process.env.RELEASE||(()=>{try{return readFileSync('RELEASE','utf8').trim()}catch{return 'dev'}})();
const base=publicURL?.pathname.replace(/\/+$/,'')||'';
const ownOrigin=publicURL?.origin??null;
const null13=()=>Array(13).fill(null);
const codeOf=()=>Array.from({length:6},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
const error=(status,code)=>Object.assign(new Error(code),{status,code});
const fail=(code,status=400)=>{throw error(status,code);};
function limited(key,max,span) {
  const t=now(); let r=rates.get(key);
  if(!r||r.end<=t){r={n:0,end:t+span};rates.set(key,r);}
  if(++r.n>max)fail('slow',429);
}
function sid(req) {return /(?:^|;\s*)yz_session=([a-f0-9]{64})(?=;|$)/.exec(req.headers.cookie||'')?.[1];}
function session(req) {
  const token=sid(req); if(!token)return null;
  const h=digest(token); const s=row('SELECT uid FROM sessions WHERE hash=? AND until>?',h,now());
  if(!s)return null;
  const user=s.uid?row('SELECT id,name FROM users WHERE id=?',s.uid):null;
  return {h,id:user?.id||h,name:user?.name||'Host',user:!!user};
}
function issue(res,user=null) {
  const token=randomBytes(32).toString('hex'), h=digest(token), age=user?2592000:604800;
  run('INSERT INTO sessions VALUES (?,?,?)',h,user?.id||null,now()+age*1000);
  res.setHeader('Set-Cookie',`yz_session=${token}; Path=${base||'/' }; Max-Age=${age}; HttpOnly; SameSite=Strict${publicURL?.protocol==='https:'?'; Secure':''}`);
  return {h,id:user?.id||h,name:user?.name||'Host',user:!!user};
}
function source(req) {return ownOrigin||`http://${req.headers.host}`;}
function json(res,d,status=200){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(d));}
async function body(req) {
  if(req.headers['content-type']?.split(';')[0]!=='application/json')fail('format',415);
  let all='', n=0;
  for await (const b of req) {n+=b.length;if(n>8192)fail('tooLong',413);all+=b;}
  try {const x=JSON.parse(all);if(x&&typeof x==='object'&&!Array.isArray(x))return x;} catch {}
  fail('format');
}
function clean(x,max){return typeof x==='string'?x.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().slice(0,max):'';}
async function account(op,b,req,res,s) {
  limited('auth:'+clientIP(req),16,60000);
  const login=clean(b.login,40).toLowerCase(), pw=b.password, name=clean(b.name,22);
  if(!/^[a-z0-9_.-]{3,30}$/.test(login)||typeof pw!=='string'||pw.length<10||pw.length>128)fail('credentials');
  if(op==='register'){
    if(name.length<2)fail('name');
    const salt=randomBytes(16).toString('hex');
    const hash=Buffer.from(await crypt(pw,salt,64)).toString('hex');
    const id=randomUUID();
    try {run('INSERT INTO users VALUES (?,?,?,?)',id,login,name,`${salt}:${hash}`);}catch(e){if(String(e.message).includes('UNIQUE'))fail('taken',409);throw e;}
    if(s)revoke(s);
    return issue(res,{id,name});
  }
  const user=row('SELECT id,name,hash FROM users WHERE login=?',login);
  const [salt,h]=(user?.hash||`${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
  const actual=Buffer.from(await crypt(pw,salt,64));
  if(!user||!timingSafeEqual(actual,Buffer.from(h,'hex')))fail('login',401);
  if(s)revoke(s);
  return issue(res,user);
}
function revoke(s){run('DELETE FROM sessions WHERE hash=?',s.h);for(const w of lobbyListeners)if(w.session.h===s.h)w.close(1008,'session');for(const set of listeners.values())for(const w of set)if(w.session.h===s.h)w.close(1008,'session');}
function persist(r) {
  const {game,timer,watchers,...rest}=r;
  run('INSERT INTO rooms VALUES (?,?,?) ON CONFLICT(code) DO UPDATE SET payload=excluded.payload,touched=excluded.touched',r.code,JSON.stringify({...rest,data:game?.save()}),now());
}
function get(code) {
  if(!/^[A-Z2-9]{6}$/.test(code))return null;
  if(rooms.has(code))return rooms.get(code);
  const saved=row('SELECT payload FROM rooms WHERE code=?',code);
  if(!saved)return null;
  const r=JSON.parse(saved.payload);
  if(r.data){r.game=new Game(r.seats.length,'0');r.game.load(r.data);delete r.data;}
  rooms.set(code,r);
  if(r.vote)voteTimers.set(code,setTimeout(()=>resolveVote(r),Math.max(0,r.vote.until-now())));
  schedule(r);return r;
}
function member(r,s){return r&&s?r.seats.findIndex(p=>p.id===s.id):-1;}
function seat(s,i){return {id:s.id,n:s.name,account:s.user,c:levels[i],bot:false};}
const titleOrder=['luck','unlucky','yahtzee','upper','straights','frugal','persistent','bigturn'];
function sticker(uid) {
  const x=q("SELECT json_extract(award,'$.id') id,COUNT(*) n,MAX(at) last FROM scores WHERE uid=? GROUP BY id",uid);
  return x.filter(a=>titleOrder.includes(a.id)).sort((a,b)=>b.n-a.n||b.last-a.last||titleOrder.indexOf(a.id)-titleOrder.indexOf(b.id))[0]?.id;
}
function hall(s) {
  const records=q('SELECT uid id,name n,total s,at FROM scores WHERE online=1 ORDER BY total DESC, at ASC LIMIT 10').map((x,i)=>({...x,c:levels[i%4]}));
  const players=s?.user?q('SELECT uid id,MAX(name) n,COUNT(*) g,MAX(total) b,ROUND(AVG(total),1) a FROM scores WHERE uid=? GROUP BY uid',s.id).map(x=>{
    const d=q('SELECT detail,award FROM scores WHERE uid=?',s.id);const t={};let sum=0,count=0;
    for(const z of d){const a=JSON.parse(z.award);if(a.ok)t[a.id]=(t[a.id]||0)+1;const l=JSON.parse(z.detail).luck;if(l!=null){sum+=l;count++;}}
    return {...x,c:levels[0],l:count?Math.round(sum/count):null,t};
  }):[];
  return {records,players};
}
function profile(s){
  if(!s.user)return null;
  return {...hall(s).players[0],wins:row('SELECT COUNT(*) n FROM scores WHERE uid=? AND rank=1',s.id).n,
    history:q('SELECT total,rank,online,at,detail,award FROM scores WHERE uid=? ORDER BY at DESC LIMIT 25',s.id).map(x=>({...x,detail:JSON.parse(x.detail),award:JSON.parse(x.award)}))};
}
function spectatorCount(r){
  let n=0;
  for(const w of listeners.get(r.code)||[])if(member(r,w.session)<0)n++;
  return n;
}
function canWatch(r,s){
  return !!r&&!!s&&r.mode==='online'&&r.listed===true&&(r.phase!=='lobby'||!!r.watchers?.has(s.id));
}
function lobbyMessages(){
  return q('SELECT id,name n,text,at,guest FROM lobby_chat ORDER BY at DESC LIMIT 60').reverse();
}
function addLobbyChat(s,b){
  limited('lobby-chat:'+s.id,8,10000);
  const text=clean(b.text,280);if(!text)fail('chat');
  const guest=s.user?0:1;
  const name=s.user?s.name:(clean(b.nick,22)||'Host');
  run('INSERT INTO lobby_chat VALUES (?,?,?,?,?)',randomUUID(),name,text,now(),guest);
  run('DELETE FROM lobby_chat WHERE id NOT IN (SELECT id FROM lobby_chat ORDER BY at DESC LIMIT 60)');
  broadcastLobby();
}
function lobbyList(s){
  return q('SELECT code,payload FROM rooms WHERE touched>? ORDER BY touched DESC LIMIT 100',now()-86400000)
    .map(({payload})=>JSON.parse(payload))
    .filter(r=>r.mode==='online'&&r.seats.length>0)
    .slice(0,30)
    .map(r=>{
      const joined=member(r,s)>=0;
      // The public lobby can advertise a locked table, but never its invite code or private title.
      return {code:r.listed||joined?r.code:null,title:r.listed||joined?r.title:'Soukromý stůl',
        phase:r.phase,listed:!!r.listed,locked:!r.listed,joined,n:r.seats.length,bots:r.bots,spectators:spectatorCount(r)};
    });
}
function broadcastLobby(){
  if(!lobbyListeners.size)return;
  const chat=lobbyMessages();
  for(const w of lobbyListeners)send(w,{type:'lobby',rooms:lobbyList(w.session),chat});
}
function clearRoomTimers(code){
  for(const [k,t] of disconnectTimers)if(k.startsWith(code+':')){clearTimeout(t);disconnectTimers.delete(k);}
  const vt=voteTimers.get(code);if(vt){clearTimeout(vt);voteTimers.delete(code);}
}
function destroyRoom(r,reason='closed'){
  clearTimeout(r.timer);clearRoomTimers(r.code);
  const set=listeners.get(r.code);
  if(set){for(const w of set){send(w,{type:'closed',reason});w.close(1000,reason);}listeners.delete(r.code);}
  r.seats=[];rooms.delete(r.code);run('DELETE FROM rooms WHERE code=?',r.code);broadcastLobby();
}
function pushEvent(r,text){
  if(!r||r.mode!=='online')return;
  r.chat=[...r.chat,{id:randomUUID(),sys:true,n:'',text,at:now()}].slice(-60);
}
function resolveVote(r){
  const v=r.vote;if(!v)return;
  const vt=voteTimers.get(r.code);if(vt){clearTimeout(vt);voteTimers.delete(r.code);}
  const vals=Object.values(v.votes);
  const altCount=vals.filter(x=>x==='alt').length;
  const botCount=vals.filter(x=>x==='bot').length;
  const chooseAlt=altCount>botCount;
  r.vote=null;
  const seat=r.seats[v.seatIndex];
  if(v.mode==='solo'&&chooseAlt){destroyRoom(r,'ended');return;}
  if(seat){
    seat.account=false;
    seat.bot=true;
    if(chooseAlt){pushEvent(r,`${seat.n} byl vyřazen ze hry.`);seat.dropped=true;seat.n=seat.n.replace(/ \(.*\)$/,'')+' (Vyřazen)';}
    else {pushEvent(r,`Za ${seat.n} dohraje počítač.`);if(!seat.n.endsWith('(Bot)'))seat.n+=' (Bot)';}
  }
  renew(r);
}
function triggerPlayerLeft(r,seatIndex){
  const seat=r.seats[seatIndex];
  if(!seat||seat.bot||r.phase!=='play'||r.mode!=='online')return;
  seat.account=false;
  const humans=r.seats.filter((p,i)=>i!==seatIndex&&!p.bot&&!p.dropped);
  if(humans.length===0){destroyRoom(r,'empty');return;}
  if(r.host===seat.id)r.host=humans[0].id;
  const mode=humans.length===1?'solo':'multi';
  r.vote={seatIndex,name:seat.n,mode,votes:{},until:now()+15000};
  pushEvent(r,`${seat.n} odešel ze stolu.`);
  const vt=voteTimers.get(r.code);if(vt)clearTimeout(vt);
  voteTimers.set(r.code,setTimeout(()=>resolveVote(r),15000));
  renew(r);
}
function view(r,s) {
  const m=r.game&&JSON.parse(r.game.state()), admin=r.host===s.id, idx=r.mode==='local'&&admin&&m&&!m.finished&&!r.seats[m.active].bot?m.active:member(r,s);
  const rolling=!!r.roll, options=rolling||r.phase!=='play'?null13():m?.points||null13();
  const active=!!m&&m.active===idx&&!m.finished&&!rolling&&r.phase==='play';
  const award=r.award&&now()-r.award.began<1600?{id:r.award.id,seat:r.award.seat,row:r.award.row,pts:r.award.pts,bonus:r.award.bonus,upper:r.award.upper||0,age:now()-r.award.began}:undefined;
  const salute=r.salute&&now()-r.salute.began<r.salute.ms?{id:r.salute.id,count:r.salute.count,tier:r.salute.tier,age:now()-r.salute.began,ms:r.salute.ms}:undefined;
  const seats=r.seats.map(({n,c,bot,id,account},i)=>({n,c,bot,...(account?{st:sticker(id)}:{}),online:r.mode==='local'||bot||id===s.id||[...(listeners.get(r.code)||[])].some(w=>w.session.id===id),...m?.cards[i]??{scores:null13(),upper:0,lower:0,bonus:0,joker:0,total:0}}));
  const v={s:r.phase==='lobby'?'setup':r.phase==='results'?'play':r.phase,t:r.token,a:m?.finished?-1:m?.active??-1,round:m?.round??1,dice:m?.dice||[0,0,0,0,0],rolls:m?.rolls||0,
    held:Array.from({length:5},(_,i)=>!!(m?.mask&(1<<i))),seats,admin,scorePreview:options,rollBonus:rolling?0:m?.bonus||0,
    me:{at:idx,active,canRoll:active&&m.canRoll,canHold:active&&m.canHold,bonus:active?m.bonus:0,eligible:active?options:null13()},
    config:{remote:false,bots:r.bots,connected:r.seats.filter(x=>!x.bot).length,cap:4,ready:true,maxBots:4-r.seats.filter(x=>!x.bot).length},
    award,salute,shake:{q:0,id:0}};
  if(rolling){const {began,...e}=r.roll;v.roll={...e,age:Math.min(e.ms,Math.max(0,now()-began))};}
  if(r.finale&&m?.finished){const f=r.finale;v.fin={id:r.match,ms:9500,age:r.skip?9500:Math.min(9500,now()-f.began),rank:m.rank,titles:m.titles,stats:m.stats,rec:f.rec};v.podium=true;}
  const vote=r.vote?{seatIndex:r.vote.seatIndex,name:r.vote.name,mode:r.vote.mode,votes:r.vote.votes,leftMs:Math.max(0,r.vote.until-now())}:undefined;
  return {code:r.code,title:r.title,phase:r.phase,mode:r.mode,listed:!!r.listed,spectators:spectatorCount(r),spectator:member(r,s)<0,vote,chat:r.chat,view:v};
}
const send=(w,x)=>{if(w.readyState===1&&w.bufferedAmount<262144)w.send(JSON.stringify(x));};
function broadcast(r){
  for(const w of listeners.get(r.code)||[]){
    if(member(r,w.session)>=0||canWatch(r,w.session))send(w,{type:'state',...view(r,w.session)});
    else w.close(1008,'room');
  }
  if(r.mode==='online')broadcastLobby();
}
function renew(r){r.token=randomUUID();persist(r);broadcast(r);schedule(r);}
function create(s,b){
  const online=b.mode==='online',local=b.mode==='local';if(online&&!s.user)fail('account',401);
  limited('room:'+s.id,20,3600000);
  let code;do{code=codeOf();}while(row('SELECT code FROM rooms WHERE code=?',code));
  const bots=online||local?0:(Number.isInteger(b.bots)?Math.max(1,Math.min(3,b.bots)):1);
  const people=local&&Array.isArray(b.people)?b.people.map(x=>clean(x,22)):[];
  if(local&&(people.length<2||people.length>4||people.some(x=>x.length===0)||new Set(people.map(x=>x.toLowerCase())).size!==people.length))fail('names');
  const r={code,host:s.id,mode:online?'online':local?'local':'solo',listed:online&&b.listed===true,title:clean(b.title,32)||`Stůl · ${s.name}`,phase:'lobby',bots,seats:local?people.map((n,i)=>i===0?{...seat(s,0),n}:{id:'local'+i,n,c:levels[i],account:false,bot:false}):[seat(s,0)],chat:[],token:randomUUID()};
  rooms.set(code,r);persist(r);if(online)broadcastLobby();if(!online)start(r);return r;
}
function join(s,b){
  const r=get(clean(b.code,12).toUpperCase());
  if(!r||r.mode!=='online')fail('room',404);
  if(member(r,s)>=0)return r;
  if(b.watch){
    if(!r.listed)fail('locked',403);
    if(!r.watchers)r.watchers=new Set();
    r.watchers.add(s.id);
    return r;
  }
  if(!s.user)fail('account',401);
  if(r.phase!=='lobby'||r.seats.length+r.bots>=4)fail('full',409);
  const i=levels.findIndex(c=>!r.seats.some(p=>p.c===c));r.seats.push(seat(s,i));pushEvent(r,`${s.name} se připojil ke stolu.`);renew(r);return r;
}
function start(r) {
  const humans=r.seats.filter(p=>!p.bot); if(humans.length+r.bots<2)fail('players',409);
  const colors=levels.filter(c=>!humans.some(p=>p.c===c));
  r.seats=[...humans,...Array.from({length:r.bots},(_,i)=>({id:'cpu'+i,n:`Počítač ${i+1}`,bot:true,c:colors[i]}))];
  r.match=randomUUID();r.game=new Game(r.seats.length,randomBytes(8).readBigInt64BE().toString());
  r.phase='play';r.roll=null;r.award=null;r.salute=null;r.finale=null;r.skip=false;r.i=0;pushEvent(r,'Partie začala!');renew(r);
}
function finish(r,m) {
  r.phase='results';
  const online=Number(r.mode==='online'&&r.seats.filter(p=>!p.bot).length>1);
  for(const [i,p] of r.seats.entries())if(p.account)
    run('INSERT OR IGNORE INTO scores VALUES (?,?,?,?,?,?,?,?,?)',r.match,p.id,p.n,m.cards[i].total,m.rank[i],online,now(),JSON.stringify(m.stats[i]),JSON.stringify(m.titles[i]));
  const top=online?q('SELECT match,uid FROM scores WHERE online=1 ORDER BY total DESC,at ASC LIMIT 10'):[];
  r.finale={began:now()+800,rec:r.seats.map(p=>{const i=top.findIndex(x=>x.match===r.match&&x.uid===p.id);return i<0?null:i+1;})};
}
function move(r,index,op,at) {
  const before=JSON.parse(r.game.state());
  if(!r.game.move(index,before.rev,op,at??-1))fail('move',409);
  const after=JSON.parse(r.game.state());
  if(op==='roll'){r.salute=null;r.roll={id:++r.i,seed:randomInt(2147483647),from:before.dice,to:after.dice,held:before.dice.map((_,i)=>!!(before.mask&(1<<i))),ms:quick?20:1100,began:now()};}
  if(op==='score'){
    r.salute=null;
    const upper=after.cards[index].bonus-before.cards[index].bonus;
    r.award={id:++r.i,seat:index,row:at,pts:before.points[at],bonus:before.bonus,upper,began:now()};
    if(after.finished)finish(r,after);
  }
  renew(r);
}
function schedule(r){
  clearTimeout(r.timer);r.timer=null;
  if(r.phase!=='play'||!r.game)return;
  if(r.roll){
    r.timer=setTimeout(()=>{
      const rid=r.roll?.id;r.roll=null;
      const m=r.game&&JSON.parse(r.game.state());
      if(m?.five&&rid){const count=Math.max(1,m.fives||1);const tier=Math.min(3,count);r.salute={id:rid,count,tier,ms:1750+650*tier,began:now()};pushEvent(r,`${r.seats[m.active]?.n||'Hráč'} hodil ${count>1?count+'. ':''}Yahtzee!`);}
      renew(r);
    },Math.max(10,r.roll.ms+r.roll.began-now()));
  }else if(r.vote){
    return;
  }else if(r.seats[JSON.parse(r.game.state()).active]?.bot){
    const activeSeat=r.seats[JSON.parse(r.game.state()).active];
    const saluteWait=r.salute?Math.max(0,r.salute.ms+r.salute.began-now()+250):0;
    r.timer=setTimeout(()=>{
      if(r.phase!=='play'||r.vote)return;
      try{
        const m=JSON.parse(r.game.state());
        if(activeSeat?.dropped){
          if(!m.rolls){move(r,m.active,'roll');return;}
          const row=m.points.findIndex(x=>x!=null);
          if(row>=0)move(r,m.active,'score',row);
          return;
        }
        if(!m.rolls){move(r,m.active,'roll');return;}
        const d=JSON.parse(r.game.bot());
        if(d.row>=0){move(r,m.active,'score',d.row);return;}
        if(d.mask!==m.mask&&!r.game.move(m.active,m.rev,'mask',d.mask))return;
        move(r,m.active,'roll');
      }catch(e){console.error('bot',e.message);}
    },quick||activeSeat?.dropped?12:Math.max(510,saluteWait));
  }
  r.timer?.unref();
}
function act(r,s,b) {
  const idx=member(r,s), watching=idx<0&&canWatch(r,s);
  if(idx<0&&!watching)fail('room',404);
  const admin=s.id===r.host;
  if(b.op==='react'){
    if(r.mode!=='online')fail('move');
    limited('react:'+s.id,1,3000);
    const kind=['fire','luck','ice','laugh','clap','tension'].includes(b.kind)?b.kind:'';
    if(!kind)fail('move');
    const name=s.user?s.name:(clean(b.nick,22)||'Divák');
    const msg={type:'react',id:randomUUID(),kind,n:name,spec:watching};
    for(const w of listeners.get(r.code)||[])send(w,msg);
    return;
  }
  if(b.op==='chat'){
    if(r.mode!=='online')fail('chat');
    limited('chat:'+s.id,8,10000);
    const text=clean(b.text,280);if(!text)fail('chat');
    const name=s.user?s.name:(clean(b.nick,22)||'Divák');
    r.chat=[...r.chat,{id:randomUUID(),n:name,text,at:now(),...(watching?{spec:true}:{})}].slice(-60);
    persist(r);broadcast(r);return;
  }
  if(b.op==='sit'&&watching){
    if(!s.user)fail('account',401);
    if(r.phase!=='lobby'||r.seats.length+r.bots>=4)fail('full',409);
    const i=levels.findIndex(c=>!r.seats.some(p=>p.c===c));r.seats.push(seat(s,i));renew(r);return;
  }
  if(watching)fail('forbidden',403);
  if(b.t!==r.token)fail('stale',409);
  if(['roll','hold','score'].includes(b.op)){
    if(r.phase!=='play'||r.roll)fail('move',409);
    if(b.op!=='roll'&&!Number.isInteger(b.at))fail('move');
    const acting=r.mode==='local'&&admin?JSON.parse(r.game.state()).active:idx;move(r,acting,b.op,b.at);return;
  }
  if(b.op==='leavePlay'&&r.mode==='online'&&r.phase==='play'){
    triggerPlayerLeft(r,idx);return;
  }
  if(b.op==='vote'&&r.vote&&!r.seats[idx]?.bot){
    const choice=b.at===1?'alt':'bot';
    r.vote.votes[s.id]=choice;
    const eligible=r.seats.filter((p,i)=>i!==r.vote.seatIndex&&!p.bot&&!p.dropped);
    if(eligible.every(p=>r.vote.votes[p.id]))resolveVote(r);
    else broadcast(r);
    return;
  }
  if(b.op==='leave'&&r.phase==='lobby'){
    const leftName=r.seats[idx]?.n||'Hráč';
    r.seats.splice(idx,1);
    if(r.seats.length===0){destroyRoom(r,'empty');return;}
    if(admin)r.host=r.seats[0].id;
    pushEvent(r,`${leftName} opustil stůl.`);
    renew(r);return;
  }
  if(!admin)fail('forbidden',403);
  switch(b.op){
    case 'cancelRoom':
      if(r.mode!=='online')fail('move');
      destroyRoom(r,'cancelled');return;
    case 'discard':
      if(r.mode==='online'||r.phase==='results')fail('move');
      clearTimeout(r.timer);r.seats=[];rooms.delete(r.code);run('DELETE FROM rooms WHERE code=?',r.code);broadcast(r);return;
    case 'bots': if(r.phase!=='lobby'||!Number.isInteger(b.at)||b.at<0||b.at+r.seats.length>4)fail('move');r.bots=b.at;break;
    case 'start':if(r.phase!=='lobby')fail('move');start(r);return;
    case 'pause': case 'pauseGame':if(r.phase!=='play'||r.roll)fail('move');r.phase='pause';break;
    case 'resume':if(r.phase!=='pause')fail('move');r.phase='play';break;
    case 'menu':case 'leaveDiscard':
      if(r.phase!=='results'&&r.phase!=='pause')fail('move');
      r.phase='lobby';r.seats=r.seats.filter(p=>!p.bot);r.game=null;r.roll=null;r.award=null;r.salute=null;r.finale=null;break;
    case 'skip': if(r.phase!=='results')fail('move');r.skip=true;break;
    case 'rematch': if(r.phase!=='results')fail('move');start(r);return;
    default:fail('move');
  }
  renew(r);
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.jpg':'image/jpeg','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.ogg':'audio/ogg','.wav':'audio/wav'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'self'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; media-src 'self'");
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/api/health')return json(res,{ok:true,release});
    if(path.startsWith('/api/')){
      let s=session(req);
      if(req.method==='GET'){
        if(path==='/api/hello'){
          if(!s){limited('guest:'+clientIP(req),60,60000);s=issue(res);}
          return json(res,{account:s.user?{name:s.name,id:s.id}:null,rooms:lobbyList(s),lobbyChat:lobbyMessages(),hall:hall(s),profile:profile(s)});
        }
        if(path==='/api/state'){
          const r=get(new URL(req.url,'http://localhost').searchParams.get('code')||'');
          if(member(r,s)<0&&!canWatch(r,s))fail('room',404);
          return json(res,view(r,s));
        }
        fail('missing',404);
      }
      if(req.method!=='POST'||req.headers.origin!==source(req))fail('origin',403);
      const b=await body(req);
      if(path==='/api/register'||path==='/api/login'){
        s=await account(path.slice(5),b,req,res,s);return json(res,{account:{name:s.name,id:s.id}});
      }
      if(!s)fail('session',401);
      if(path==='/api/logout'){revoke(s);issue(res);return json(res,{ok:true});}
      if(path==='/api/lobby-chat'){addLobbyChat(s,b);return json(res,{ok:true});}
      if(path==='/api/join'){limited('join:'+s.id,24,60000);limited('join-ip:'+clientIP(req),100,60000);}
      if(path==='/api/create'||path==='/api/join')return json(res,{code:(path==='/api/create'?create(s,b):join(s,b)).code});
      if(path==='/api/action'){
        limited('action:'+s.id,90,10000);
        const r=get(clean(b.code,12));if(!r)fail('room',404);act(r,s,b);return json(res,{ok:true});
      }
      fail('missing',404);
    }
    if(req.method!=='GET'&&req.method!=='HEAD')fail('missing',404);
    if(path==='/'||path==='/hrat'||path==='/index.html'){
      const html=shareMetadata(readFileSync(resolve(publicDir,'index.html'),'utf8'),publicURL);
      res.writeHead(200,{'Content-Type':types['.html'],'Content-Length':Buffer.byteLength(html),'Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:html);return;
    }
    const file=resolve(publicDir,'.'+path);
    if(!file.startsWith(publicDir+sep)||!types[extname(file)])fail('missing',404);
    let st;try{st=statSync(file);}catch{fail('missing',404);}
    if(!st.isFile())fail('missing',404);
    res.writeHead(200,{'Content-Type':types[extname(file)],'Content-Length':st.size,'Cache-Control':'no-cache'});
    if(req.method==='HEAD')res.end();else createReadStream(file).pipe(res);
  }catch(e){if(!e.status)console.error(e.message);if(!res.headersSent)json(res,{error:e.code||'server'},e.status||500);else res.end();}
});
const ws=new WebSocketServer({noServer:true,maxPayload:1024});
server.on('upgrade',(req,socket,head)=>{
  try{
    const u=new URL(req.url,'http://localhost'),s=session(req);
    if(req.headers.origin!==source(req)||!s||u.pathname!=='/ws')return socket.destroy();
    if(u.searchParams.get('lobby')==='1'){
      ws.handleUpgrade(req,socket,head,w=>{
        w.session=s;w.alive=true;w.on('pong',()=>w.alive=true);w.on('error',()=>{});
        if(lobbyListeners.size>=128){w.close(1008,'limit');return;}
        lobbyListeners.add(w);
        w.on('close',()=>lobbyListeners.delete(w));
        send(w,{type:'lobby',rooms:lobbyList(s),chat:lobbyMessages()});
      });
      return;
    }
    const r=get(u.searchParams.get('code')||'');
    if(member(r,s)<0&&!canWatch(r,s))return socket.destroy();
    ws.handleUpgrade(req,socket,head,w=>{
      w.session=s;w.alive=true;w.on('pong',()=>w.alive=true);w.on('error',()=>{});
      const set=listeners.get(r.code)||new Set();if(set.size>=16){w.close(1008,'limit');return;}
      set.add(w);listeners.set(r.code,set);
      const isSpec=member(r,s)<0;
      const specName=s.user?s.name:(clean(u.searchParams.get('nick')||'',22)||'Divák');
      if(isSpec){pushEvent(r,`${specName} (Divák) začal sledovat hru.`);persist(r);}
      const dk=r.code+':'+s.id;
      if(disconnectTimers.has(dk)){clearTimeout(disconnectTimers.get(dk));disconnectTimers.delete(dk);}
      w.on('close',()=>{
        set.delete(w);if(!set.size)listeners.delete(r.code);
        if(!rooms.has(r.code)||!r.seats.length)return;
        const si=member(r,s);
        if(si<0&&r.mode==='online'){pushEvent(r,`${specName} (Divák) přestal sledovat hru.`);persist(r);}
        if(si>=0&&r.mode==='online'&&r.phase==='play'&&!r.seats[si]?.bot&&![...set].some(p=>p.session.id===s.id)){
          disconnectTimers.set(dk,setTimeout(()=>{disconnectTimers.delete(dk);triggerPlayerLeft(r,si);},30000));
        }
        broadcast(r);
      });
      w.on('message',raw=>{
        try{
          limited('ws:'+s.id,32,1000);const b=JSON.parse(raw);
          const m=JSON.parse(r.game?.state()||'null');
          if(b.op!=='shake'||r.phase!=='play'||r.roll||!m?.canRoll||m.active!==member(r,s)||b.t!==r.token||![b.q,b.x,b.y].every(Number.isFinite))return;
          const clip=(x,l,h)=>Math.max(l,Math.min(h,x));
          for(const peer of set)if(peer!==w)send(peer,{type:'shake',q:clip(b.q,0,1),x:clip(b.x,-1,1),y:clip(b.y,-1,1),t:r.token});
        }catch{}
      });
      broadcast(r);
    });
  }catch{socket.destroy();}
});
setInterval(()=>{
  for(const w of ws.clients){if(!w.alive)w.terminate();else{w.alive=false;w.ping();}}
  for(const [k,v] of rates)if(v.end<now())rates.delete(k);
  for(const [k,r] of rooms)if(!listeners.has(k)&&!r.timer)rooms.delete(k);
  run('DELETE FROM sessions WHERE until<?',now());
  run('DELETE FROM rooms WHERE touched<?',now()-14*86400000);
},30000).unref();
process.on('SIGTERM',()=>{for(const w of ws.clients)w.terminate();server.close(()=>db.close());});
server.listen(Number(process.env.PORT||4581),process.env.HOST||'127.0.0.1');
