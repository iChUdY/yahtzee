import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'

const base=process.env.QA_ONLINE_URL
test('self-host browser: sign up, invite, chat, submit and reconnect from separate devices',{skip:!base,timeout:36000},async()=>{
  const desk=await chromium.launch(process.env.QA_CHROME?{channel:'chrome'}:{})
  const phone=await webkit.launch()
  try{
    const host=await desk.newPage({viewport:{width:1366,height:768}})
    const guest=await phone.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true})
    const errors=[]
    for(const p of [host,guest])p.on('pageerror',e=>errors.push(e.message))
    const id=Date.now().toString(36)
    async function signUp(page,label){
      await page.goto(base)
      await page.getByRole('button',{name:'Vytvořit účet',exact:true}).click()
      await page.getByLabel('Přihlašovací jméno').fill('qa_'+label.toLowerCase()+'_'+id)
      await page.getByLabel('Přezdívka').fill(label)
      await page.getByLabel('Heslo').fill('fixture-only-'+id)
      await page.getByRole('button',{name:'Vytvořit účet',exact:true}).click()
      await page.getByRole('heading',{name:'Online stoly'}).waitFor()
    }
    await signUp(host,'Jana')
    await signUp(guest,'Karel')
    await host.getByLabel('Název stolu').fill('Zimní stůl')
    await host.getByRole('button',{name:'Nový stůl'}).click()
    await host.locator('.lobby-room .code').waitFor()
    const code=await host.locator('.lobby-room .code').textContent()
    await guest.getByLabel('Kód od kamaráda').fill(code)
    await guest.getByRole('button',{name:'Připojit se',exact:true}).click()
    await host.locator('.people').getByText('Karel',{exact:true}).waitFor()
    await guest.getByRole('button',{name:'Chat',exact:true}).click()
    await guest.getByRole('textbox',{name:'Zpráva'}).fill('Jdeme házet')
    await guest.getByRole('button',{name:'Poslat',exact:true}).click()
    await host.getByRole('button',{name:'Chat',exact:true}).click()
    await host.locator('#messages').getByText('Jdeme házet',{exact:false}).waitFor()
    await host.getByRole('button',{name:'Zavřít chat',exact:true}).click()
    await guest.getByRole('button',{name:'Zavřít chat',exact:true}).click()
    await host.getByRole('button',{name:'Zahájit hru',exact:true}).click()
    await host.getByRole('button',{name:'Hodit kostky'}).click()
    await host.locator('.ledger button[data-legal=true]').first().click()
    await guest.frameLocator('iframe').locator('button.cup:not([disabled])').waitFor()
    await guest.reload()
    await guest.frameLocator('iframe').locator('button.cup:not([disabled])').waitFor()
    assert.ok(new URL(guest.url()).searchParams.get('stul')===code)
    assert.deepEqual(errors,[])
  }finally{await Promise.all([desk.close(),phone.close()])}
})
