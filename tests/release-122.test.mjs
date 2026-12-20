import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../dist/engine.mjs';

test('1.2.2 engine: five-of-a-kind tracking, fives counter, and legacy save compatibility (no fives field)', () => {
  const g = new Game(2, '42');
  const s0 = JSON.parse(g.state());
  assert.equal(s0.five, false);
  assert.equal(s0.fives, 0);

  // Roll once and save.
  assert.equal(g.move(0, s0.rev, 'roll', -1), true);
  const saved = JSON.parse(g.save());
  // Simulate pre-1.2.2 saved state where "fives" was absent from stats.
  for (const st of saved.stats) {
    assert.equal(typeof st.fives, 'number');
    delete st.fives;
  }
  const restored = new Game(2, '0');
  restored.load(JSON.stringify(saved));
  const afterLoad = JSON.parse(restored.state());
  assert.equal(afterLoad.rolls, 1);
  assert.equal(typeof afterLoad.fives, 'number');
});

test('1.2.2 engine: Hasbro Yahtzee 50 points, +100 bonus and joker rules', () => {
  // Deterministic seed search for a five-of-a-kind roll on first roll.
  let found = null;
  for (let seed = 1; seed < 50000; seed++) {
    const g = new Game(1, String(seed));
    const s0 = JSON.parse(g.state());
    g.move(0, s0.rev, 'roll', -1);
    const s1 = JSON.parse(g.state());
    if (s1.five) {
      found = { seed, s1, g };
      break;
    }
  }
  assert.ok(found, 'expected a deterministic seed producing five-of-a-kind');
  assert.equal(found.s1.five, true);
  assert.equal(found.s1.fives, 1);
  assert.equal(found.s1.points[11], 50);
  assert.equal(found.s1.bonus, 0);

  // Score 50 in Yahtzee row.
  assert.equal(found.g.move(0, found.s1.rev, 'score', 11), true);
  const afterScore = JSON.parse(found.g.state());
  assert.equal(afterScore.cards[0].scores[11], 50);
  assert.equal(afterScore.cards[0].total, 50);
});

test('repeat Yahtzee uses upper priority, lower Joker scores or scratch; zero does not pay a bonus', () => {
  function preset(rows) {
    const g=new Game(1,'949');
    const fresh=JSON.parse(g.save());
    const used=Object.keys(rows).length;
    for(const [index,points] of Object.entries(rows))fresh.m.cards[0].rows[index]=points;
    fresh.m.rev=2*used;
    fresh.stats[0].turns=used;
    fresh.stats[0].rolls=used;
    fresh.stats[0].yahtzees=rows[11]===50?1:0;
    fresh.stats[0].fives=fresh.stats[0].yahtzees;
    g.load(JSON.stringify(fresh));
    const s=JSON.parse(g.state());
    assert.equal(g.move(0,s.rev,'roll',-1),true);
    return [g,JSON.parse(g.state())];
  }
  const [g,upper]=preset({11:50});
  assert.equal(upper.bonus,100);
  assert.deepEqual(upper.points.map((x,i)=>x===null?null:i).filter(x=>x!==null),[3]);
  assert.equal(upper.points[3],20);
  assert.equal(g.move(0,upper.rev,'score',8),false);
  assert.equal(g.move(0,upper.rev,'score',3),true);
  assert.equal(g.move(0,upper.rev,'score',3),false);
  assert.equal(JSON.parse(g.state()).cards[0].joker,100);

  const [,lower]=preset({3:20,11:50});
  assert.equal(lower.bonus,100);
  assert.deepEqual(lower.points.slice(6),[20,20,25,30,40,null,20]);
  assert.ok(lower.points.slice(0,6).every(x=>x===null));

  const [,scratch]=preset({3:20,6:20,7:20,8:25,9:30,10:40,11:50,12:20});
  assert.equal(scratch.bonus,100);
  assert.deepEqual(scratch.points,[0,0,0,null,0,0,null,null,null,null,null,null,null]);

  const [,zero]=preset({3:20,11:0});
  assert.equal(zero.bonus,0);
  assert.deepEqual(zero.points.slice(6),[20,20,25,30,40,null,20]);
});
