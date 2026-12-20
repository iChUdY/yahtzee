import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {shareMetadata} from '../lib/share-metadata.mjs'
const input=readFileSync(new URL('../web/index.html',import.meta.url),'utf8')
test('share preview is portable and absolute only on the configured host',()=>{
  assert.equal(shareMetadata(input),input)
  assert.match(input,/property="og:image" content="\.\/assets\/art\/yahtzee-desktop-preview\.jpg"/)
  const html=shareMetadata(input,'https://example.test/games/dice')
  for(const name of ['og:url','canonical','og:image','twitter:image'])assert.ok(html.includes(name))
  assert.match(html,/property="og:url" content="https:\/\/example\.test\/games\/dice\/"/)
  assert.match(html,/property="og:image" content="https:\/\/example\.test\/games\/dice\/assets\/art\/yahtzee-desktop-preview\.jpg"/)
  assert.doesNotMatch(html,/hosting\.pilsfree\.net/)
  assert.throws(()=>shareMetadata(input,'https://user:pass@example.test'))
})
