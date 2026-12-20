import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../dist/engine.mjs'
const state=g=>JSON.parse(g.state())
test('Kotlin GameCenter seed, wrong-seat and stale input, stable held dice and save round trip',()=>{
  const g=new Game(2,'100')
  assert.equal(g.move(1,0,'roll',-1),false)
  assert.equal(g.move(0,0,'roll',-1),true)
  assert.deepEqual(state(g).dice,[5,1,1,3,2])
  assert.equal(g.move(0,0,'roll',-1),false)
  assert.equal(g.move(0,1,'hold',0),true)
  assert.equal(g.move(0,2,'roll',-1),true)
  assert.equal(state(g).dice[0],5)
  const restored=new Game(2,'0');restored.load(g.save())
  assert.deepEqual(state(restored),state(g))
  assert.equal(g.move(0,3,'score',12),true)
  assert.equal(state(g).active,1)
  assert.equal(state(g).rolls,0)
})
test('complete deterministic four-seat match: 13 rows, tied-rank contract, distinct titles and raw stats',()=>{
  const g=new Game(4,'-9223372036854775808')
  let turns=0
  while(!state(g).finished){
    const s=state(g); assert.equal(g.move(s.active,s.rev,'roll',-1),true);const r=state(g)
    const row=r.points.findIndex(x=>x!=null)
    assert.equal(g.move(r.active,r.rev,'score',row),true);turns++
  }
  const f=state(g);assert.equal(turns,52);assert.equal(new Set(f.titles.map(t=>t.id)).size,4)
  f.cards.forEach((c,i)=>{assert.equal(c.scores.filter(x=>x!==null).length,13);assert.equal(f.rank[i],1+f.cards.filter(x=>x.total>c.total).length)})
  assert.ok(f.stats.every(x=>x.rolls===13&&x.turns===13&&x.first===13&&x.luck>=0&&x.luck<=1000))
})
