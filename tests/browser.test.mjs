import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
const base=process.env.QA_URL
const opts={timeout:25000}
for(const [kind,browser,ctx] of [
  ['desktop',chromium,{viewport:{width:1440,height:900}}],
  ['tablet',webkit,{viewport:{width:1024,height:768},hasTouch:true}],
  ['phone',webkit,{viewport:{width:390,height:844},hasTouch:true,isMobile:true}]
]){
test(kind+' loads, enters guest game and rolls from real controls',{...opts,skip:!base},async()=>{
  const b=await browser.launch(browser===chromium&&process.env.QA_CHROME?{channel:'chrome'}:{})
  try{
    const page=await b.newPage(ctx)
    const failure=[];page.on('pageerror',e=>failure.push(e.message))
    await page.goto(base)
    await page.getByRole('button',{name:'Hrát proti počítači'}).click()
    await page.getByRole('button',{name:'Hrát',exact:true}).click()
    if(kind==='phone'){
      const f=page.frameLocator('iframe');const cup=f.locator('button.cup')
      await cup.waitFor()
      console.log('mobile cup:',await cup.getAttribute('aria-label'))
      await cup.click({timeout:5000})
      await f.locator('button.tile:not([disabled])').first().waitFor({timeout:8000})
      const box=await page.locator('iframe').boundingBox();assert.ok(box.y+box.height<=844.5)
      await f.locator('button.tile:not([disabled])').first().click()
    }else{
      await page.getByRole('button',{name:'Hodit kostky'}).click()
      await page.locator('.ledger button[data-legal=true]').first().waitFor()
      await page.locator('.ledger button[data-legal=true]').first().click()
      assert.equal(await page.locator('.worktop').count(),1)
    }
    assert.deepEqual(failure,[])
  }finally{await b.close()}
})
}
test('phone passes one device from first to second player and shows his live controls',{timeout:24000,skip:!base},async()=>{
  const b=await webkit.launch()
  try{
    const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
    await p.goto(base)
    await p.getByRole('button',{name:'Hrát na střídačku'}).click()
    await p.getByRole('button',{name:'Hrát',exact:true}).click()
    const f=p.frameLocator('iframe'), cup=f.locator('button.cup')
    await cup.click({timeout:6000})
    await f.locator('button.tile:not([disabled])').first().click({timeout:7000})
    await p.getByRole('heading',{name:'Předat zařízení'}).waitFor({timeout:5000})
    assert.match(await p.locator('.handoff').textContent(),/Hráč 2/)
    await p.getByRole('button',{name:'Pokračovat',exact:true}).click()
    assert.equal(await cup.isEnabled(),true)
    await cup.click()
    await f.locator('button.tile:not([disabled])').first().waitFor({timeout:6000})
  }finally{await b.close()}
})
test('full mobile local match opens the animated scorepad and player details',{timeout:45000,skip:!base},async()=>{
  const b=await webkit.launch()
  try{
    const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
    await p.clock.install()
    await p.goto(base)
    await p.getByRole('button',{name:'Hrát na střídačku'}).click()
    await p.getByRole('button',{name:'Hrát',exact:true}).click()
    const f=p.frameLocator('iframe'), cup=f.locator('button.cup')
    for(let i=0;i<26;i++){
      await cup.click({timeout:4000})
      await p.clock.fastForward(1150)
      await f.locator('button.tile:not([disabled])').first().click({timeout:4000})
      if(i<25)await p.getByRole('button',{name:'Pokračovat',exact:true}).click({timeout:4000})
    }
    await p.clock.fastForward(900)
    await f.locator('.finale .pad').waitFor({state:'attached',timeout:7000})
    await f.locator('.finale').click()
    await f.locator('.cards button.card').first().click()
    assert.equal(await f.locator('dialog[open]').count(),1)
  }finally{await b.close()}
})

test('warm browser reload goes offline and can play both local modes with no API', {timeout:30000,skip:!base}, async()=>{
  const b=await chromium.launch(process.env.QA_CHROME?{channel:'chrome'}:{})
  try{
    const context=await b.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true})
    const p=await context.newPage()
    await p.goto(base)
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:10000})
    const requests=[]
    p.on('request',req=>{if(/\/api\/(create|action|state)(?:\?|$)/.test(req.url()))requests.push(req.url())})
    await context.setOffline(true)
    await p.reload()
    await p.getByRole('button',{name:'Hrát proti počítači'}).click()
    await p.getByRole('button',{name:'Hrát',exact:true}).click()
    const f=p.frameLocator('iframe')
    await f.locator('button.cup').click()
    await f.locator('button.tile:not([disabled])').first().click()
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('yahtzee-offline-v1-solo')).counter>=3)
    await p.reload()
    await f.locator('button.cup').waitFor()
    assert.match(p.url(),/mistni=solo/)
    await p.goto(base)
    await p.getByRole('button',{name:'Hrát na střídačku'}).click()
    await p.getByRole('button',{name:'Hrát',exact:true}).click()
    await f.locator('button.cup').click()
    await f.locator('button.tile:not([disabled])').first().click()
    await p.getByRole('heading',{name:'Předat zařízení'}).waitFor()
    await p.getByRole('button',{name:'Pokračovat',exact:true}).click()
    await f.locator('button.cup').click()
    await f.locator('button.tile:not([disabled])').first().waitFor()
    await f.getByRole('button',{name:'Pauza',exact:true}).click()
    await f.getByRole('button',{name:'Uložit a odejít',exact:true}).click()
    await p.getByRole('button',{name:'Hrát na střídačku'}).click()
    await p.getByRole('button',{name:'Pokračovat',exact:true}).click()
    await f.getByRole('button',{name:'Pokračovat',exact:true}).click()
    await f.locator('button.tile:not([disabled])').first().waitFor()
    assert.deepEqual(requests,[])
  }finally{await b.close()}
})

test('offline Yahtzee uses the new salute after the roll, scores 50, and does not replay after reopening',{timeout:24000,skip:!base},async()=>{
  const {Game}=await import('../dist/engine.mjs')
  const b=await webkit.launch()
  try{
    const p=await b.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true})
    const game=new Game(2,'949').save()
    await p.addInitScript(game=>{
      const key='yahtzee-offline-v1-local'
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
        v:1,mode:'local',phase:'play',players:[{n:'Alena',c:0x4681b1,bot:false},{n:'Boris',c:0xc96b55,bot:false}],
        id:'five-deterministic',counter:0,game,roll:null,award:null,end:null,rec:[]
      }))
    },game)
    await p.goto(new URL('?mistni=local',base).href)
    const f=p.frameLocator('iframe')
    await f.locator('button.cup').click()
    await f.locator('.prize.salute:not([hidden])').getByText('YAHTZEE!',{exact:true}).waitFor()
    await p.reload()
    await f.locator('button.tile:not([disabled])').first().waitFor()
    assert.equal(await f.locator('.prize.salute:not([hidden])').count(),0)
    await f.locator('button.tile').filter({hasText:'Yahtzee'}).filter({hasText:'50'}).click()
    const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('yahtzee-offline-v1-local')))
    const reopened=new Game(2,'0');reopened.load(saved.game)
    assert.equal(JSON.parse(reopened.state()).cards[0].scores[11],50)
  }finally{await b.close()}
})
