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
  assert.deepEqual(o.own, { paid: [5000], free: [2142], onGrand: 5000 });
  assert.equal(o.cost, 55);
});

test('the Grand wears what helps borrowers most, without changing the team', () => {
  const o = best(riderTeam());
  // A borrower brings Riders: +20% for every Rider first, then Teatime, which gives 15% on a support.
  assert.deepEqual([o.own.free, o.own.onGrand], [[2142], 910]);
  assert.deepEqual([ownOf(o), o.cost, o.total], [[330, 910, 2052, 2142, 2209, 2509], 106, 51306]);

  // A +20% CE that few of the class can use is worth less to them than one for everybody.
  const without = best(riderTeam({ enabledCes: MANA.filter(n => n !== 2142) }));
  assert.equal(without.own.free[0], 910);

  // But it always beats +10% for everybody: borrowers look for a support that fits their team.
  const { free, onGrand } = best(riderTeam({ enabledCes: MANA.filter(n => n !== 2142 && n !== 910) })).own;
  assert.deepEqual([free[0], onGrand].map(no => mini.ces.find(c => c.no === no).sup), [200, 200]);

  assert.equal(best(riderTeam({ costCap: 46 })).own.onGrand, null);
  assert.equal(best(riderTeam({ grandQuest: false })).own.onGrand, null);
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

// Every way to equip is tried and compared with what the engine says, for all four options.
test('matches brute force on random teams', () => {
  let seed = 20261228;
  const random = () => { // mulberry32
    seed = (seed + 0x6D2B79F5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const rnd = n => Math.floor(random() * n);
  const pick = list => list[rnd(list.length)];
  const subsets = (list, max) => list.reduce((acc, x) => acc.concat(acc.filter(s => s.length < max).map(s => [...s, x])), [[]]);
  const compare = (a, b) => a.map((x, i) => x - b[i]).find(d => d) ?? 0;
  const seen = { freeSlot: 0, grandSupport: 0, normal: 0, forms: 0, starSupport: 0, starMax: 0, even: 0, tightCost: 0 };

  for (let round = 0; round < 200; round++) {
    const ces = Array.from({ length: 7 }, (_, i) => {
      const flat = rnd(7) === 0 ? 50 : 0; // CEs with flat points work for everyone, as in the real data
      const own = flat ? 0 : pick([20, 25, 50, 100, 200]);
      return { no: 100 + i, cost: pick([5, 9, 12]), group: rnd(3) ? 'mana' : 'campaign', all: flat > 0 || rnd(3) === 0, own, sup: own && rnd(4) === 0 ? own * 3 : own, flat };
    });
    const conditional = ces.filter(c => !c.all).map(c => c.no);
    const servants = Array.from({ length: 2 + rnd(3) }, (_, i) => ({
      no: i + 1, cost: pick([4, 7, 12, 16]),
      forms: Array.from({ length: 1 + rnd(2) }, (_, k) => ({ kind: 'ascension', stages: [k + 1], hits: conditional.filter(() => rnd(2)) })),
    }));
    const grandQuest = rnd(2) === 1;
    const team = servants.map((s, i) => member(s.no, i < 2, { grand: i === 0, receives: i === 0 || rnd(5) > 0, bond15: rnd(5) === 0, star: rnd(2) === 0 }));
    const servantCost = servants.reduce((a, s) => a + s.cost, 0);
    const input = {
      base: 500 + rnd(4000), costCap: servantCost + rnd(50), grandQuest, team, allowCostume: true,
      enabledCes: ces.map(c => c.no), support: { front: rnd(2) === 1, grand: rnd(2) === 1, pinned: null },
    };
    const byNo = new Map(ces.map(c => [c.no, c]));
    const bonus = 250 * team.filter(m => m.bond15).length;
    const receivers = team.map((m, i) => ({ ...m, forms: servants[i].forms })).filter(m => m.receives);
    // [percentage, unrounded bond] of each receiver in their best form
    const worth = (own, sup) => receivers.map(m => {
      const w = 100 + (m.front ? 20 : 0) + (input.support.front ? 4 : 0);
      let best = [0, 0];
      for (const form of m.forms) {
        let pct = 0;
        let flat = 0;
        for (const [set, side] of [[own, 'own'], [sup, 'sup']]) {
          for (const no of set) {
            const ce = byNo.get(no);
            if (ce.all || form.hits.includes(no)) { pct += ce[side]; flat += ce.flat; }
          }
        }
        const raw = input.base * w * (1000 + pct + bonus) + flat * 100000;
        if (raw > best[1]) best = [pct, raw];
      }
      return best;
    });
    const sum = (list, keep = () => true) => list.reduce((a, [, raw], i) => (keep(receivers[i]) ? a + raw : a), 0);
    const hasStar = receivers.some(m => m.star);
    const score = {
      total: w => [sum(w)],
      starMax: w => [sum(w, m => m.star), sum(w)],
      even: w => [Math.min(...w.map(([pct]) => pct)), sum(w)],
    };
    score.starSupport = score.starMax;
    const free = grandQuest ? 1 : 0;
    const paid = set => set.map(no => byNo.get(no).cost).sort((a, b) => b - a).slice(free);
    const costOf = set => servantCost + paid(set).reduce((a, c) => a + c, 0);
    const fits = set => paid(set).length <= team.length && costOf(set) <= input.costCap;
    const owns = subsets(ces.map(c => c.no), team.length + free).filter(fits);
    const sups = subsets(ces.filter(c => c.group === 'mana').map(c => c.no), grandQuest && input.support.grand ? 2 : 1);

    const { options } = solve(input, { servants, ces });
    const found = id => options.find(o => o.ids.includes(id));
    const check = (id, ownSets) => {
      let top = null;
      let cost = Infinity;
      for (const a of ownSets) for (const b of sups) {
        const s = score[id](worth(a, b));
        const order = top ? compare(s, top) : 1;
        if (order > 0) cost = Infinity;
        if (order >= 0) { top = s; cost = Math.min(cost, costOf(a)); }
      }
      const o = found(id);
      assert.equal(fits(ownOf(o)), true, `round ${round}, ${id}: over cost`);
      assert.deepEqual(score[id](worth(ownOf(o), o.support)), top, `round ${round}, ${id}`);
      assert.equal(o.cost, cost, `round ${round}, ${id}: a cheaper set is as good`);
    };
    check('total', owns);
    check('even', owns);
    if (hasStar) {
      check('starMax', owns);
      check('starSupport', [ownOf(found('total'))]);
    }
    seen.freeSlot += found('total').own.free.length;
    seen.grandSupport += found('total').support.length === 2;
    seen.normal += !grandQuest;
    seen.forms += found('total').rows.some(r => r.stages?.[0] === 2);
    seen.tightCost += paid(ownOf(found('total'))).length < team.length;
    for (const id of ['starSupport', 'starMax', 'even']) seen[id] += Boolean(found(id)) && found(id) !== found('total');
  }
  for (const [what, times] of Object.entries(seen)) assert.ok(times >= 10, `${what} came up only ${times} times`);
});
