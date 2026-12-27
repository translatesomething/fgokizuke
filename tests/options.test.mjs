import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { solve, supportTable, bestSupportPerServant } from '../site/js/engine.js';
import { defaultState, reduce, toInput } from '../site/js/state.js';
import { mini, riderTeam, mixedTeam, member, ownOf, pcts } from './helpers.mjs';

const star108 = (o = {}) => riderTeam({ members: { 108: { star: true } }, ...o });
const options = input => solve(input, mini).options;
const byId = (input, id) => options(input).find(o => o.ids.includes(id));
const brief = row => [row.support, row.total];

test('starred servant: four options in order', () => {
  assert.deepEqual(options(star108()).map(o => o.ids), [['total'], ['starSupport'], ['starMax'], ['even']]);
});

test('starSupport keeps the own CEs and changes only the support', () => {
  const o = byId(star108(), 'starSupport');
  assert.deepEqual(ownOf(o), ownOf(byId(star108(), 'total')));
  assert.deepEqual([o.support, pcts(o), o.total], [[2142, 2583], [750, 750, 750, 950, 950], 48497]);
});

test('starMax changes both sides', () => {
  const o = byId(star108(), 'starMax');
  assert.deepEqual([ownOf(o), o.support], [[330, 910, 1080, 1121, 2142, 2583], [2142, 2583]]);
  assert.deepEqual([pcts(o), o.total], [[650, 1050, 650, 650, 650], 46219]);
});

test('even raises the lowest servant', () => {
  const o = byId(riderTeam(), 'even');
  assert.deepEqual([pcts(o), o.total], [[900, 900, 900, 900, 900], 50510]);
});

test('no star means no star options, and equal results merge', () => {
  assert.deepEqual(options(riderTeam()).map(o => o.ids), [['total'], ['even']]);
  assert.deepEqual(options(mixedTeam()).map(o => o.ids), [['total', 'even']]);
});

test('a star on a servant that earns no bond is ignored', () => {
  const input = riderTeam({ members: { 108: { star: true, receives: false } } });
  assert.equal(options(input).some(o => o.ids.includes('starMax')), false);
});

test('servants that earn no bond are ignored by even', () => {
  const o = byId(riderTeam({ members: { 108: { receives: false } } }), 'even');
  assert.ok(Math.min(...o.rows.filter(r => r.no !== 108).map(r => r.pct)) >= 900);
});

test('two stars maximise their combined bond', () => {
  const o = byId(riderTeam({ members: { 23: { star: true }, 27: { star: true } } }), 'starMax');
  assert.deepEqual(o.rows.filter(r => [23, 27].includes(r.no)).map(r => r.pct), [1200, 1200]);
});

test('pinned support is used by every option', () => {
  for (const o of options(star108({ support: { pinned: [330, 2142] } }))) assert.deepEqual(o.support, [330, 2142]);
});

test('support table for the whole team', () => {
  const input = riderTeam();
  const table = supportTable(input, mini, ownOf(byId(input, 'total')), null);
  assert.deepEqual(table.pairs.map(brief), [
    [[910, 2142], 51306], [[330, 2142], 49976], [[2052, 2142], 49484], [[2142, 2209], 49293], [[330, 910], 48649],
  ]);
  assert.deepEqual(brief(table.single), [[2142], 47319]);
  assert.equal(table.pairs[0].targetPct, null);
});

test('support table for one servant ranks by that servant first', () => {
  const input = riderTeam();
  const { pairs } = supportTable(input, mini, ownOf(byId(input, 'total')), 108);
  assert.deepEqual([pairs[0].support, pairs[0].targetPct, pairs[0].total], [[2142, 2583], 750, 48497]);
  assert.deepEqual([pairs[1].support, pairs[1].targetPct], [[910, 2142], 700]);
});

test('support table ignores a pinned support and respects size', () => {
  const input = riderTeam({ support: { pinned: [330] } });
  const own = ownOf(byId(riderTeam(), 'total'));
  const { pairs } = supportTable(input, mini, own, null, 2);
  assert.deepEqual(pairs.map(p => p.support), [[910, 2142], [330, 2142]]);
});

test('support table with a normal support lists single CEs', () => {
  const input = mixedTeam();
  const table = supportTable(input, mini, ownOf(byId(input, 'total')), null);
  assert.deepEqual(table.pairs.slice(0, 3).map(brief), [[[2233], 35199], [[2052], 35046], [[910], 34925]]);
  assert.equal(table.single, null);
});

test('best support for each servant', () => {
  const input = riderTeam();
  const list = bestSupportPerServant(input, mini, ownOf(byId(input, 'total')));
  assert.deepEqual(list.map(({ no, row }) => [no, ...brief(row)]), [
    [30, [2052, 2142], 49484], [108, [2142, 2583], 48497], [24, [2052, 2142], 49484],
    [23, [2142, 2209], 49293], [27, [2142, 2209], 49293],
  ]);
  const capped = riderTeam({ members: { 23: { receives: false } } });
  assert.equal(bestSupportPerServant(capped, mini, ownOf(byId(capped, 'total'))).some(x => x.no === 23), false);
});

test('supports are ranked on unrounded bond', () => {
  // The two starred servants earn exactly as much either way; rounding alone made 910+2509 look 1 point better.
  const data = JSON.parse(readFileSync(new URL('../site/data/data.json', import.meta.url), 'utf8'));
  const team = [119, 280, 20, 442, 283].map((no, i) => member(no, i < 2, { grand: i === 0, star: i < 2 }));
  const input = riderTeam({ team });
  const o = solve(input, data).options.find(x => x.ids.includes('starSupport'));
  assert.deepEqual([o.support, o.total], [[330, 910], 42039]);

  const other = riderTeam({ team: [3, 245, 465, 2, 402].map((no, i) => member(no, i < 2, { grand: i === 0 })) });
  const [total] = solve(other, data).options;
  assert.deepEqual(supportTable(other, data, ownOf(total), null).pairs[0].support, total.support);
});

test('by default, spare cost goes to small bond CEs', () => {
  const data = JSON.parse(readFileSync(new URL('../site/data/data.json', import.meta.url), 'utf8'));
  let state = reduce(defaultState(), { type: 'setQuest', questId: 'free' }, data);
  [2, 216, 385, 30, 24].forEach((no, index) => { state = reduce(state, { type: 'putServant', index, no }, data); });
  const [best] = solve(toInput(state, data), data).options;
  assert.deepEqual([best.own.paid, best.cost, best.total], [[99, 330, 2052, 2142, 2233], 117, 35449]);
});

test('the largest case is fast', () => {
  const data = JSON.parse(readFileSync(new URL('../site/data/data.json', import.meta.url), 'utf8'));
  const varied = data.servants.filter(s => new Set(s.forms.map(f => f.hits.join())).size > 1)
    .sort((a, b) => b.forms.length - a.forms.length || a.cost - b.cost).slice(0, 5);
  const team = varied.map((s, i) => member(s.no, i < 2, { grand: i === 0, star: i === 1 }));
  const input = riderTeam({ team, costCap: 200, enabledCes: data.ces.map(c => c.no) });
  const start = performance.now();
  const { options: found } = solve(input, data);
  const ms = performance.now() - start;
  assert.ok(found.length >= 2);
  assert.ok(ms < 1000, `took ${Math.round(ms)} ms`);
});
