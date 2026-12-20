import {test} from 'node:test'
import assert from 'node:assert/strict'
import {webkit,chromium} from 'playwright'
const base=process.env.QA_URL
for(const [name,browser,options] of [
  ['mobile WebKit',webkit,{viewport:{width:393,height:852},hasTouch:true,isMobile:true}],
  ['desktop Chromium',chromium,{viewport:{width:1250,height:760}}],
]){
  test(name+' starts with sound on and remembers mute',{skip:!base,timeout:18000},async()=>{
    const b=await browser.launch(browser===chromium&&process.env.QA_CHROME?{channel:'chrome'}:{})
    try{
      const p=await b.newPage(options)
      await p.addInitScript(()=>{
        window.testStarts=0
        const src=globalThis.AudioBufferSourceNode?.prototype
        if(src){const start=src.start;src.start=function(...args){const result=start.apply(this,args);window.testStarts++;return result}}
      })
      const master=p.locator('#audio')
      await p.goto(base)
      assert.equal(await master.getAttribute('aria-pressed'),'true')
      await p.getByRole('button',{name:'Hrát proti počítači'}).click()
      if(name.startsWith('mobile')){
        await p.getByRole('button',{name:'Hrát',exact:true}).click()
        const f=p.frameLocator('iframe'), toggle=f.getByRole('switch')
        await f.locator('button[role=switch][aria-checked=true]').waitFor()
        const cup=f.locator('button.cup')
        await cup.tap()
        await f.locator('button.tile:not([disabled])').first().waitFor()
        const starts=await f.locator('body').evaluate(()=>window.testStarts)
        assert.ok(starts>0,'dice source actually started')
        await toggle.tap()
        await p.waitForFunction(()=>localStorage.getItem('yahtzee-sound')==='off')
        assert.equal(await toggle.getAttribute('aria-checked'),'false')
      }else{
        await p.goto(base)
        await master.click()
        await p.waitForFunction(()=>localStorage.getItem('yahtzee-sound')==='off')
      }
      await p.goto(base)
      assert.equal(await master.getAttribute('aria-pressed'),'false')
      if(name.startsWith('mobile')){
        await p.getByRole('button',{name:'Hrát proti počítači'}).click()
        await p.getByRole('button',{name:'Hrát',exact:true}).click()
        await p.frameLocator('iframe').locator('button[role=switch][aria-checked=false]').waitFor()
      }
    }finally{await b.close()}
  })
}
