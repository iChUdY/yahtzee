// Run from the repository root: node --test tv-app/repos/games/yahtzee/tests/phone-sound.test.mjs
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, webkit } from 'playwright'
import { buildController } from '../../../../../scripts/tv-app/game-controller.mjs'

const moduleDir=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const fixture=`<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style>
<script>
  window.fixtureMessages=[]
  const launch = () => {
    document.querySelector('iframe')?.remove()
    const frame = Object.assign(document.createElement('iframe'),{src:'/index.html#fixture'})
    frame.setAttribute('sandbox','allow-scripts')
    document.body.append(frame)
  }
  window.addEventListener('message',e=>{
    if(e.data.ready!=='fixture'||e.source!==document.querySelector('iframe').contentWindow)return
    const {port1,port2}=new MessageChannel()
    let current=''
    port1.onmessage=({data})=>{
      fixtureMessages.push(data)
      if(data.type==='ready')project(true)
      if(data.type==='input'&&data.kind==='action')port1.postMessage({type:'ack',cmd:data.cmd})
    }
    const base={s:'play',t:'turn',round:1,a:0,dice:[0,0,0,0,0],held:[false,false,false,false,false],rolls:0,
      me:{at:0,active:true,canRoll:true,canHold:false,bonus:0,eligible:Array(13).fill(null)},
      seats:[{n:'Hráč A',c:10225222,online:true,scores:Array(13).fill(null),upper:0,bonus:0,total:0}],admin:true}
    const project=(resume=false,patch={})=>{
      if(resume)current=String(Number(current||'0')+1).padStart(24,'0')
      port1.postMessage({type:'view',view:{...base,...patch},me:{id:'phone-a'},lang:'cs',...(resume?{resumed:true,interaction:current}:{})})
    }
    window.fixture={project,suspend:()=>port1.postMessage({type:'suspend'}),dispose:()=>port1.postMessage({type:'dispose'}),
      shellPreference:enabled=>port1.postMessage({type:'soundPreference',interaction:current,enabled}),launch}
    e.source.postMessage({attach:'fixture',lifecycle:1},'*',[port2])
  })
  window.addEventListener('DOMContentLoaded',launch)
</script>`

for (const configured of (process.env.YAHTZEE_TEST_ENGINES??'chromium').split(',')) test(`Yahtzee phone sound, ${configured}`,async()=>{
  const directory=await mkdtemp(join(tmpdir(),'yahtzee-phone-test-'))
  const server=createServer(async(req,res)=>{
    const files={'/index.html':'text/html','/main.js':'text/javascript','/main.css':'text/css'}
    const type=files[req.url]
    if(req.url==='/'){res.setHeader('content-type','text/html');return res.end(fixture)}
    if(!type){res.statusCode=404;return res.end()}
    res.setHeader('content-type',type)
    res.end(await readFile(join(directory,req.url.slice(1))))
  })
  let browser
  try {
    await buildController(moduleDir,directory)
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    browser=await (configured==='webkit'?webkit:chromium).launch(
      process.env.YAHTZEE_CHROME_CHANNEL&&configured==='chromium'?{channel:process.env.YAHTZEE_CHROME_CHANNEL}:{})
    for(const viewport of [{width:320,height:480},{width:568,height:292},{width:844,height:390}]){
      const page=await browser.newPage({viewport,isMobile:true,hasTouch:true})
      await page.addInitScript(()=>{
        if(window===window.parent)return
        const original=globalThis.AudioContext
        const count={context:0,start:0,stop:0,active:0}
        window.audioProbe=count
        window.AudioContext=class extends original{
          constructor(){super();count.context++;window.audioContextProbe=this}
          createBufferSource(){
            const source=super.createBufferSource(), start=source.start.bind(source),stop=source.stop.bind(source)
            // Keep genuine WebAudio voices alive through Playwright touch latency,
            // even while another browser/suite is exercising this Mac.
            source.playbackRate.value=.025
            let active=false
            const finished=()=>{if(active){active=false;count.active--}}
            source.addEventListener('ended',finished)
            source.start=(...args)=>{start(...args);count.start++;active=true;count.active++}
            source.stop=(...args)=>{stop(...args);count.stop++;finished()}
            return source
          }
        }
      })
      await page.goto(`http://127.0.0.1:${server.address().port}`)
      const frame=page.frameLocator('iframe'), toggle=frame.getByRole('switch',{name:'Zvuky hry na telefonu'})
      const cup=frame.locator('.cup')
      const audio=()=>frame.locator('body').evaluate(()=>window.audioProbe)
      const get=()=>toggle.getAttribute('aria-checked')
      const audioRunning=()=>frame.locator('body').evaluate(()=>window.audioContextProbe?.state==='running')
      const wait=async(predicate)=>{
        for(let i=0;i<60;i++){if(await predicate())return;await new Promise(r=>setTimeout(r,25))}
        assert.fail('Timed out waiting for fixture state at '+viewport.width+'×'+viewport.height)
      }
      await toggle.waitFor()
      assert.equal(await get(),'false')
      assert.equal(await toggle.evaluate(()=>{
        try{localStorage.getItem('yahtzee');return false}catch{return true}
      }),true,'sandbox isolates phone storage')
      const box=await toggle.boundingBox()
      assert.ok(box.width>=44&&box.height>=44&&box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width&&box.y+box.height<=viewport.height+.5,JSON.stringify(box))
      const roll=(id,age=0,ms=2400)=>({id,age,seed:42,from:[0,0,0,0,0],to:[1,3,5,4,6],held:[false,false,false,false,false],ms})
      await page.evaluate(roll=>fixture.project(false,{roll}),roll(0,0,600))
      await page.waitForTimeout(500)
      assert.deepEqual(await audio(),{context:0,start:0,stop:0,active:0},'full roll is silent with the default preference')
      await page.evaluate(()=>window.fixture.shellPreference(true))
      await toggle.evaluate(element=>element.click()) // programmatic input cannot opt in
      assert.equal(await get(),'false')
      // A genuine opt-in does not send an action to the TV.
      await toggle.tap()
      assert.equal(await get(),'true')
      assert.equal((await audio()).context,1)
      await wait(audioRunning)
      assert.equal((await audio()).start,0)
      assert.equal(await page.evaluate(()=>fixtureMessages.filter(x=>x.type==='input').length),0)

      await page.evaluate(roll=>fixture.project(false,{roll}),roll(1,0,6000))
      await wait(async()=>(await audio()).start===1)
      assert.equal((await audio()).active,1,'throw is playing before the mute touch')
      await toggle.tap()
      assert.equal(await get(),'false')
      await toggle.tap()
      assert.equal(await get(),'true')
      await wait(audioRunning)
      await page.waitForTimeout(2200)
      let counts=await audio()
      assert.equal(counts.start,1,'toggling back on must not revive the old impact')
      assert.equal(counts.stop,1,'mute stops the current throw')
      assert.equal(counts.active,0,'mute leaves no playing voice')
      await page.evaluate(roll=>fixture.project(false,{roll}),roll(2,0,6000))
      await wait(async()=>(await audio()).start===2)
      assert.equal((await audio()).active,1,'throw is playing before suspension')
      await page.evaluate(()=>fixture.suspend())
      await wait(()=>toggle.isDisabled())
      counts=await audio()
      assert.equal(counts.stop,2,'lease suspension stops the current throw')
      assert.equal(counts.active,0,'suspension leaves no playing voice')
      await page.evaluate(roll=>fixture.project(true,{roll}),roll(2,340))
      await wait(()=>toggle.isEnabled())
      assert.equal(await get(),'true','user choice survives a same-frame reconnect')
      await page.waitForTimeout(350)
      assert.equal((await audio()).start,2,'resume never replays old projection')

      await page.evaluate(roll=>fixture.project(false,{roll}),roll(3,0,1600))
      await wait(async()=>(await audio()).start===5) // fresh throw + impact + settle
      // Simulated document visibility event routes through the actual SDK park handler.
      await frame.locator('body').evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true})
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await wait(()=>toggle.isDisabled())
      assert.ok((await audio()).stop>2,'background stops any settling dice')
      assert.equal((await audio()).active,0,'background leaves no playing voice')
      await page.evaluate(()=>fixture.launch())
      await wait(async()=>await get()==='false')
      assert.deepEqual(await audio(),{context:0,start:0,stop:0,active:0})
      assert.equal(await cup.count(),1)
      await page.close()
    }
  } finally {
    await browser?.close()
    await new Promise(resolve=>server.close(resolve))
    await rm(directory,{force:true,recursive:true})
  }
})
