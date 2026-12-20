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
test('full mobile match opens the animated scorepad and player details',{timeout:26000,skip:!process.env.QA_FAST_URL},async()=>{
  const b=await webkit.launch()
  try{
    const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
    await p.goto(process.env.QA_FAST_URL)
    await p.getByRole('button',{name:'Hrát na střídačku'}).click()
    await p.getByRole('button',{name:'Hrát',exact:true}).click()
    const f=p.frameLocator('iframe'), cup=f.locator('button.cup')
    await cup.waitFor()
    await p.evaluate(async()=>{
      const code=new URLSearchParams(location.search).get('stul')
      const state=()=>fetch('./api/state?code='+code).then(r=>r.json()).then(r=>r.view)
      const act=(op,t,at)=>fetch('./api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,op,t,at})}).then(r=>{if(!r.ok)throw Error('action '+r.status)})
      for(let i=0;i<26;i++){
        let v=await state()
        await act('roll',v.t)
        do{await new Promise(r=>setTimeout(r,25));v=await state()}while(!v.me.eligible.some((x)=>x!=null))
        await act('score',v.t,v.me.eligible.findIndex((x)=>x!=null))
        await new Promise(r=>setTimeout(r,145))
      }
    })
    await p.locator('.handoff').evaluateAll(nodes=>nodes.forEach(n=>n.close()))
    await f.locator('.finale .pad').waitFor({state:'attached',timeout:7000})
    await f.locator('.finale').click()
    await f.locator('.cards button.card').first().click()
    assert.equal(await f.locator('dialog[open]').count(),1)
  }finally{await b.close()}
})
