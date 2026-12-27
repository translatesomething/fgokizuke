import test from 'node:test';
import assert from 'node:assert/strict';
import { bondOf, solve } from '../site/js/engine.js';
import { mini, MANA, riderTeam, mixedTeam, member, ownOf, pcts } from './helpers.mjs';

const best = (input, data = mini) => {
  const r = solve(input, data);
  assert.equal(r.error, null);
  return r.options[0];
};
const rowOf = (option, no) => option.rows.find(r => r.no === no);

test('bond formula matches the reported in-game value', () => {
  const run = { base: 855, front: true, supportFront: true, pct: 1100, bonus: 750 };
  assert.equal(bondOf({ ...run, flat: 0 }), 3021);
  assert.equal(bondOf({ ...run, flat: 50 }), 3071);
  assert.equal(bondOf({ base: 100, front: false, supportFront: false, pct: 0, bonus: 0, flat: 0 }), 100);
});

test('grand quest: rider team', () => {
  const o = best(riderTeam());
  assert.deepEqual(ownOf(o), [330, 910, 2052, 2142, 2209, 2509]);
  assert.equal(o.own.free.length, 1);
  assert.deepEqual(o.support, [910, 2142]);
  assert.equal(o.cost, 106);
  assert.equal(o.total, 51306);
  assert.deepEqual(pcts(o), [900, 700, 900, 1100, 1100]);
  assert.deepEqual(o.rows.map(r => r.bond), [11185, 10007, 9380, 10367, 10367]);
});

test('row parts explain the percentage, with support values from the support side', () => {
  const row = rowOf(best(riderTeam()), 108);
  assert.equal(row.parts.reduce((a, p) => a + p.pct, 0), row.pct);
  assert.deepEqual(row.parts.filter(p => p.ce === 910), [
    { ce: 910, pct: 50, from: 'own' }, { ce: 910, pct: 150, from: 'support' },
  ]);
});

test('normal quest never uses the free slot, even with a grand on the team', () => {
  const o = best(riderTeam({ grandQuest: false }));
  assert.deepEqual(ownOf(o), [330, 2052, 2142, 2209, 2509]);
  assert.deepEqual(o.own.free, []);
  assert.deepEqual(o.support, [2142]);
  assert.equal(o.total, 45989);
});

test('mixed team at two cost caps', () => {
  const a = best(mixedTeam());
  assert.deepEqual([ownOf(a), a.support, a.cost, a.total], [[330, 2052, 2142, 2233], [2233], 112, 35199]);
  const b = best(mixedTeam({ costCap: 100 }));
  assert.deepEqual([ownOf(b), b.support, b.cost, b.total], [[330, 2052, 2233], [2233], 100, 33619]);
});

test('ascension advice appears only where the form matters', () => {
  const o = best(mixedTeam());
  assert.deepEqual(rowOf(o, 385).stages, [1]);
  assert.equal(rowOf(o, 385).costumeOnly, false);
  assert.equal(rowOf(o, 2).stages, null);
});

test('pinned support is used as given', () => {
  assert.equal(best(riderTeam({ support: { pinned: [330, 2142] } })).total, 49976);
  const none = best(riderTeam({ support: { pinned: [] } }));
  assert.equal(none.total, 42001);
  assert.deepEqual(none.support, []);
});

test('servant cost above the cap is an error, exactly at the cap is not', () => {
  assert.deepEqual(solve(mixedTeam({ costCap: 63 }), mini), { error: 'SERVANT_COST', servantCost: 64, options: [] });
  const o = best(mixedTeam({ costCap: 64 }));
  assert.deepEqual(ownOf(o), []);
  assert.equal(o.support.length, 1);
});

test('free slot still works with no cost left', () => {
  const o = best(riderTeam({ costCap: 46 }));
  assert.deepEqual([o.own.paid.length, o.own.free.length, o.cost], [0, 1, 46]);
});

test('empty team and nobody receiving bond are errors', () => {
  assert.equal(solve(riderTeam({ team: [] }), mini).error, 'EMPTY');
  const capped = Object.fromEntries([30, 108, 24, 23, 27].map(no => [no, { receives: false }]));
  assert.equal(solve(riderTeam({ members: capped }), mini).error, 'NO_RECEIVER');
});

test('a capped servant earns nothing and does not steer the choice', () => {
  const o = best(riderTeam({ members: { 23: { receives: false }, 27: { receives: false } } }));
  assert.equal(rowOf(o, 23).bond, 0);
  assert.equal(o.total, o.rows.reduce((a, r) => a + r.bond, 0));
  assert.equal(ownOf(o).includes(2509), false);
});

test('bond 15 adds 25% to everyone but keeps the CEs', () => {
  const plain = best(riderTeam());
  const o = best(riderTeam({ members: { 30: { bond15: true } } }));
  assert.deepEqual([ownOf(o), o.support, pcts(o)], [ownOf(plain), plain.support, pcts(plain)]);
  assert.equal(rowOf(o, 108).bond, bondOf({ base: 4748, front: true, supportFront: true, pct: 700, bonus: 250, flat: 0 }));
});

test('a disabled CE is dropped on the own side only', () => {
  const o = best(riderTeam({ enabledCes: MANA.filter(n => n !== 2142) }));
  assert.equal(ownOf(o).includes(2142), false);
  assert.equal(o.support.includes(2142), true);
});

test('own CEs never repeat and support CEs are distinct', () => {
  const o = best(riderTeam());
  assert.equal(new Set(ownOf(o)).size, ownOf(o).length);
  assert.equal(new Set(o.support).size, 2);
});

test('the costliest CE takes the free slot', () => {
  const cheap = { ...mini.ces[0], no: 5000, group: 'campaign', all: true, cost: 9, own: 100, sup: 100, flat: 0 };
  const data = { ...mini, ces: [...mini.ces, cheap] };
  // Room for one paid CE of cost 9 only.
  const o = best(riderTeam({ costCap: 46 + 9, enabledCes: [...MANA, 5000] }), data);
  assert.deepEqual(o.own, { paid: [5000], free: [2142] });
  assert.equal(o.cost, 55);
});

test('costume forms count only when allowed', () => {
  const servant = {
    ...mini.servants.find(s => s.no === 30),
    forms: [{ kind: 'base', stages: [], hits: [2142] }, { kind: 'costume', stages: [], hits: [1949, 2142] }],
  };
  const data = { ...mini, servants: [servant] };
  const team = [member(30, true, { grand: true })];
  const on = best(riderTeam({ team }), data);
  assert.equal(on.rows[0].costumeOnly, true);
  assert.equal(on.support.includes(1949) || ownOf(on).includes(1949), true);
  const off = best(riderTeam({ team, allowCostume: false }), data);
  assert.equal(off.rows[0].costumeOnly, false);
  assert.equal(off.rows[0].stages, null);
  assert.equal(ownOf(off).includes(1949), false);
});

test('matches brute force on random teams', () => {
  let seed = 12345;
  const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  const pick = list => list[rnd(list.length)];
  const subsets = (list, max) => list.reduce((acc, x) => acc.concat(acc.filter(s => s.length < max).map(s => [...s, x])), [[]]);

  for (let round = 0; round < 200; round++) {
    const ces = Array.from({ length: 8 }, (_, i) => {
      const flat = rnd(6) === 0 ? 50 : 0;
      const own = flat ? 0 : pick([20, 25, 50, 100, 200]);
      return { no: 100 + i, cost: pick([5, 9, 12]), group: rnd(3) ? 'mana' : 'campaign', all: rnd(3) === 0, own, sup: own && rnd(4) === 0 ? own * 3 : own, flat };
    });
    const conditional = ces.filter(c => !c.all).map(c => c.no);
    const hits = () => conditional.filter(() => rnd(2));
    const servants = Array.from({ length: 2 + rnd(3) }, (_, i) => ({
      no: i + 1, cost: pick([4, 7, 12, 16]),
      forms: Array.from({ length: 1 + rnd(2) }, (_, k) => ({ kind: 'ascension', stages: [k + 1], hits: hits() })),
    }));
    const grandQuest = rnd(2) === 1;
    const team = servants.map((s, i) => member(s.no, i < 2, { grand: i === 0, receives: i === 0 || rnd(5) > 0, bond15: rnd(5) === 0 }));
    const servantCost = servants.reduce((a, s) => a + s.cost, 0);
    const input = {
      base: 500 + rnd(4000), costCap: servantCost + rnd(50), grandQuest, team, allowCostume: true,
      enabledCes: ces.map(c => c.no), support: { front: rnd(2) === 1, grand: rnd(2) === 1, pinned: null },
    };
    const byNo = new Map(ces.map(c => [c.no, c]));
    const bonus = 250 * team.filter(m => m.bond15).length;
    const raw = (own, sup) => team.reduce((sum, m, i) => {
      if (!m.receives) return sum;
      const w = 100 + (m.front ? 20 : 0) + (input.support.front ? 4 : 0);
      return sum + Math.max(...servants[i].forms.map(f => {
        const on = no => byNo.get(no).all || f.hits.includes(no);
        const pct = own.filter(on).reduce((a, no) => a + byNo.get(no).own, 0) + sup.filter(on).reduce((a, no) => a + byNo.get(no).sup, 0);
        const flat = [...own, ...sup].filter(on).reduce((a, no) => a + byNo.get(no).flat, 0);
        return input.base * w * (1000 + pct + bonus) + flat * 100000;
      }));
    }, 0);
    const free = grandQuest ? 1 : 0;
    const fits = set => {
      const costs = set.map(no => byNo.get(no).cost).sort((a, b) => b - a).slice(free);
      return costs.length <= team.length && servantCost + costs.reduce((a, c) => a + c, 0) <= input.costCap;
    };
    const owns = subsets(ces.map(c => c.no), team.length + free).filter(fits);
    const sups = subsets(ces.filter(c => c.group === 'mana').map(c => c.no), grandQuest && input.support.grand ? 2 : 1);
    let expected = 0;
    for (const a of owns) for (const b of sups) expected = Math.max(expected, raw(a, b));
    const o = best(input, { servants, ces });
    assert.equal(fits(ownOf(o)), true, `round ${round}: over cost`);
    assert.equal(raw(ownOf(o), o.support), expected, `round ${round}`);
  }
});
