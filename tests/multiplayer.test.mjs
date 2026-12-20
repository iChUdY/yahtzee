import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join as path} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {WebSocket} from 'ws'
test('four seats, room privacy, chat and results; bot guest and persistence after restart',{timeout:50000},async()=>{
  const data=await mkdtemp(path(tmpdir(),'yahtzee-qa-'))
  const n=createServer();n.listen(0,'127.0.0.1');await once(n,'listening');const port=n.address().port;n.close()
  const origin=`http://127.0.0.1:${port}`
  let server,ws
  const settle=async fn=>{for(let i=0;i<130;i++){try{const x=await fn();if(x)return x}catch{}await wait(17)}throw Error('timed out')}
  const boot=async()=>{server=spawn(process.execPath,['server/main.mjs'],{env:{...process.env,NODE_ENV:'test',PORT:String(port),YAHTZEE_DATA_DIR:data},stdio:['ignore','ignore','inherit']});await settle(async()=>(await fetch(origin+'/api/health')).ok)}
  const stop=async()=>{if(server?.exitCode===null){server.kill('SIGTERM');await once(server,'exit')}}
  function client(){
    let cookie
    const call=async(p,b,status=200)=>{
      const r=await fetch(origin+'/api/'+p,{headers:{...(cookie?{cookie}:{}),...(b?{'Content-Type':'application/json',origin}:{})},method:b?'POST':'GET',body:b?JSON.stringify(b):undefined})
      if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
      const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d
    }
    return {call,socket(code){return new WebSocket(origin.replace('http','ws')+'/ws?code='+code,{headers:{cookie,origin}})}}
  }
  try{
    await boot()
    const guest=client()
    assert.equal((await guest.call('hello')).account,null)
    await guest.call('create',{mode:'online'},401)
    const solo=(await guest.call('create',{mode:'solo',bots:1})).code
    let s=await guest.call('state?code='+solo);assert.equal(s.view.seats.length,2)
    async function soloStep(){
      let s=await settle(async()=>{const r=await guest.call('state?code='+solo);return r.phase==='results'||r.view.me.active?r:null})
      if(s.phase==='results')return true
      await guest.call('action',{code:solo,t:s.view.t,op:'roll'})
      s=await settle(async()=>{const r=await guest.call('state?code='+solo);return r.view.me.eligible.some(x=>x!=null)?r:null})
      await guest.call('action',{code:solo,t:s.view.t,op:'score',at:s.view.me.eligible.findIndex(x=>x!=null)})
      return false
    }
    const names=['Jana','Pavel','Lenka','Eva','David'];const p=names.map(client)
    await Promise.all(p.map(async(a,i)=>{await a.call('hello');await a.call('register',{login:'qa_'+i,password:'test-heslo-tady-'+i,name:names[i]},200)}))
    const {code}=await p[0].call('create',{mode:'online',listed:true,title:'Stůl test'})
    assert.equal((await p[1].call('hello')).rooms[0].code,code)
    for(const a of p.slice(1,4))await a.call('join',{code})
    await p[4].call('join',{code},409)
    await p[4].call('state?code='+code,null,404)
    async function view(a){return (await a.call('state?code='+code)).view}
    const first=await view(p[0]);assert.equal(first.seats.length,4)
    ws=p[2].socket(code);const msg=once(ws,'message')
    await once(ws,'open');assert.equal(JSON.parse((await msg)[0]).code,code)
    const chat=once(ws,'message');await p[1].call('action',{op:'chat',code,text:'Ahoj od stolu'});assert.equal(JSON.parse((await chat)[0]).chat.at(-1).text,'Ahoj od stolu')
    await p[1].call('action',{op:'start',code,t:first.t},403)
    await p[0].call('action',{op:'start',code,t:first.t})
    const start=await view(p[0]);await p[1].call('action',{op:'roll',code,t:start.t},409)
    for(let i=0;i<52;i++){
      const a=p[i%4], v=await view(a)
      await a.call('action',{op:'roll',code,t:v.t})
      const r=await settle(async()=>{const x=await view(a);return x.me.eligible.some(y=>y!=null)?x:null})
      if(i===0){
        const bystander=await view(p[1]);assert.ok(bystander.scorePreview.some(x=>x!=null));assert.ok(bystander.me.eligible.every(x=>x===null))
        await a.call('action',{op:'score',code,t:v.t,at:0},409)
      }
      await a.call('action',{op:'score',code,t:r.t,at:r.me.eligible.findIndex(x=>x!=null)})
    }
    const end=await view(p[2]);assert.equal(end.fin.rank.length,4);assert.equal(end.fin.stats[1].turns,13)
    for(let i=0;i<13;i++)assert.equal(await soloStep(),false)
    assert.equal(await soloStep(),true)
    assert.equal((await guest.call('hello')).profile,null)
    ws.close();await once(ws,'close')
    await stop();await boot()
    const profile=(await p[2].call('hello')).profile
    assert.equal(profile.g,1);assert.equal(profile.history.length,1)
    assert.equal((await view(p[2])).fin.id,end.fin.id)
    const after=client();await after.call('hello');const login=await after.call('login',{login:'qa_2',password:'test-heslo-tady-2'})
    assert.equal(login.account.name,'Lenka')
  }finally{ws?.terminate();await stop();await rm(data,{recursive:true,force:true})}
})
