// Run from the repository root: node --test tv-app/repos/games/yahtzee/tests/score-paint.test.mjs
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { chromium, webkit } from 'playwright'
import { buildController } from '../../../../../scripts/tv-app/game-controller.mjs'

const moduleDir=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const fixture=`<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style>
<script>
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
    window.fixture={project}
    e.source.postMessage({attach:'fixture',lifecycle:1},'*',[port2])
  })
  window.addEventListener('DOMContentLoaded',launch)
</script>`

for(const engine of (process.env.YAHTZEE_TEST_ENGINES??'chromium,webkit').split(','))test(`Yahtzee score glyphs stay in their own tiles, ${engine}`, async()=>{
  const directory=await mkdtemp(join(tmpdir(),'yahtzee-score-paint-'))
  let browser
  const server=createServer(async(req,res)=>{
    const files={'/index.html':'text/html','/main.js':'text/javascript','/main.css':'text/css'}
    if(req.url==='/'){res.setHeader('content-type','text/html');return res.end(fixture)}
    const type=files[req.url]
    if(!type){res.statusCode=404;return res.end()}
    res.setHeader('content-type',type)
    res.end(await readFile(join(directory,req.url.slice(1))))
  })
  try {
    await buildController(moduleDir,directory)
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    browser=await (engine==='webkit'?webkit:chromium).launch(
      process.env.YAHTZEE_CHROME_CHANNEL&&engine==='chromium'?{channel:process.env.YAHTZEE_CHROME_CHANNEL}:{})
    for(const viewport of [{width:393,height:852},{width:375,height:560},{width:844,height:390}]){
      const page=await browser.newPage({viewport,deviceScaleFactor:2,hasTouch:true})
      await page.goto(`http://127.0.0.1:${server.address().port}`)
      const frame=page.frameLocator('iframe'), shelf=frame.locator('.shelf')
      const row=shelf.locator('[data-category="11"] .stamp')
      await row.waitFor()
      const pixels=async()=>PNG.sync.read(await row.screenshot({scale:'device'})).data
      const baseline=await pixels()
      assert.equal(await frame.locator('.surface').evaluate(el=>getComputedStyle(el).filter),'none')
      assert.equal(await shelf.locator('.stamp svg').first().evaluate(el=>getComputedStyle(el).filter),'none')
      assert.equal(await row.evaluate(el=>getComputedStyle(el).contain),'paint')
      let firstDice
      for(const id of [1,2,3]){
        const roll={id,age:0,seed:id*42,from:[0,0,0,0,0],to:[1,3,5,4,6],held:[false,false,false,false,false],ms:2400}
        await page.evaluate(roll=>fixture.project(false,{roll}),roll)
        // Sample multiple compositor frames during the real animated roll. Verify
        // the intended glyphs exist and no ink is painted onto the wide score row.
        for(let i=0;i<3;i++){
          const dice=await frame.locator('.dice-paint').evaluate(canvas=>canvas.toDataURL())
          if(!i)firstDice=dice
          if(i===2)assert.notEqual(firstDice,dice,'dice canvas is animating during paint check')
          assert.equal(await shelf.locator('button.tile').count(),13)
          assert.deepEqual(await shelf.locator('.stamp svg').evaluateAll(nodes=>nodes.map(node=>Number(node.closest('.tile').dataset.category)).sort((a,b)=>a-b)),[0,1,2,3,4,5,8,9,10])
          const current=await pixels()
          const diff=current.reduce((n,b,i)=>n+(Math.abs(b-baseline[i])>12?1:0),0)
          assert.ok(diff<=12,`score row pixels differ during roll (${diff}), ${JSON.stringify(viewport)}`)
        }
        await page.evaluate(()=>fixture.project())
      }
      await page.close()
    }
  } finally {
    await browser?.close()
    server.close()
    await rm(directory,{force:true,recursive:true})
  }
})
