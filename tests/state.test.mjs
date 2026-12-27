import test from 'node:test';
import assert from 'node:assert/strict';
import { FREE, KENSAN, groupOf } from '../site/js/quests.js';
import { allowedGroup, classProblems, defaultState, load, reduce, save, toInput } from '../site/js/state.js';
import { mini, MANA } from './helpers.mjs';

const campaign = { ...mini.ces[0], no: 9000, group: 'campaign' };
const data = { ...mini, ces: [...mini.ces, campaign] };
const run = (state, ...actions) => actions.reduce((s, a) => reduce(s, a, data), state);
const put = (index, no) => ({ type: 'putServant', index, no });
const toggle = (index, key) => ({ type: 'toggle', index, key });
const nos = state => state.slots.map(s => s?.no ?? null);
const grands = state => state.slots.filter(s => s?.grand).map(s => s.no);
const memory = (seed = {}) => ({
  items: { ...seed },
  getItem(k) { return this.items[k] ?? null; },
  setItem(k, v) { this.items[k] = v; },
});
const KEY = 'fgokizuke:v1';
const riders = run(defaultState(), put(0, 30), put(1, 108), put(2, 24), put(3, 23), put(4, 27));

test('quest list', () => {
  assert.deepEqual(KENSAN.map(q => [q.id, q.bond]), [
    ['k1', 3164], ['k2', 3385], ['k3', 3622], ['k4', 3876], ['k5', 4147], ['k6', 4438], ['k7', 4748],
  ]);
  assert.equal(KENSAN[6].name, '冠位研鑽戦 Ⅶ');
  assert.deepEqual(FREE, { id: 'free', name: 'Free quest', bond: 3797 });
});

test('class groups', () => {
  assert.equal(groupOf('103'), '103');
  assert.equal(groupOf('108'), 'extra1');
  assert.equal(groupOf('115'), 'extra1');
  assert.equal(groupOf('109'), 'extra2');
  assert.equal(groupOf('132'), 'extra2');
  assert.equal(groupOf(null), null);
});

test('class trait type does not matter', () => {
  assert.equal(groupOf(103), '103');
  assert.equal(groupOf(110), 'extra1');
});

test('defaults', () => {
  const s = defaultState();
  assert.deepEqual([s.questId, s.costCap, s.freeBond, s.supportFront, s.supportGrand, s.pinned], ['k7', 118, 3797, true, true, null]);
  const input = toInput(s, data);
  assert.deepEqual([input.base, input.grandQuest, input.support.grand, input.team], [4748, true, true, []]);
  assert.deepEqual(input.enabledCes, [...MANA, 9000]);
});

test('language', () => {
  assert.equal(defaultState('ja-JP').lang, 'ja');
  assert.equal(defaultState('ja').lang, 'ja');
  assert.equal(defaultState('vi').lang, 'en');
  assert.equal(defaultState(undefined).lang, 'en');
  const ja = run(defaultState(), { type: 'setLang', lang: 'ja' });
  assert.equal(ja.lang, 'ja');
  assert.equal(run(ja, { type: 'setLang', lang: 'xx' }).lang, 'ja');
  const storage = memory();
  save(ja, storage);
  assert.equal(load(storage, data, 'en-US').lang, 'ja');
  assert.equal(load(memory(), data, 'ja-JP').lang, 'ja');
});

test('reduce does not change the state it is given', () => {
  const before = structuredClone(riders);
  run(riders, put(0, 2), toggle(1, 'star'), { type: 'clearSlot', index: 2 }, { type: 'toggleCe', no: 330 });
  assert.deepEqual(riders, before);
});

test('there is exactly one grand', () => {
  assert.deepEqual(grands(riders), [30]);
  assert.deepEqual(grands(run(riders, toggle(1, 'grand'))), [108]);
  assert.deepEqual(grands(run(riders, toggle(0, 'grand'))), [30]);
  assert.deepEqual(grands(run(riders, { type: 'clearSlot', index: 0 })), [108]);
  assert.deepEqual(grands(run(riders, { type: 'clearSlot', index: 1 })), [30]);
  assert.deepEqual(grands(run(riders, put(0, 2))), [2]);
});

test('same servant cannot be placed twice and keeps its flags when moved', () => {
  const starred = run(riders, toggle(1, 'star'), { type: 'clearSlot', index: 4 });
  const moved = run(starred, put(4, 108));
  assert.deepEqual(nos(moved), [30, null, 24, 23, 108]);
  assert.equal(moved.slots[4].star, true);
  assert.deepEqual(run(riders, put(0, 30)), riders);
});

test('moving the grand onto another servant keeps one grand', () => {
  assert.deepEqual(grands(run(riders, put(2, 30))), [30]);
  assert.deepEqual(grands(run(riders, put(0, 108))), [108]);
});

test('unknown servants, slots and actions change nothing', () => {
  for (const action of [put(0, 99999), put(7, 2), toggle(9, 'star'), toggle(0, 'no'), { type: 'nope' }, { type: 'setQuest', questId: 'k9' }]) {
    assert.deepEqual(run(riders, action), riders);
  }
});

test('member flags reach the engine input', () => {
  const s = run(riders, toggle(1, 'star'), toggle(2, 'receives'), toggle(0, 'bond15'));
  const team = toInput(s, data).team;
  assert.deepEqual(team[0], { no: 30, front: true, grand: true, receives: true, bond15: true, star: false });
  assert.equal(team[1].star, true);
  assert.equal(team[2].receives, false);
});

test('free quest input', () => {
  const free = run(riders, { type: 'setQuest', questId: 'free' }, { type: 'setFreeBond', value: '1234' });
  const input = toInput(free, data);
  assert.deepEqual([input.grandQuest, input.support.grand, input.base], [false, false, 1234]);
  const back = run(free, { type: 'setQuest', questId: 'k1' });
  assert.deepEqual(grands(back), [30]);
  assert.deepEqual([toInput(back, data).base, toInput(back, data).support.grand], [3164, true]);
});

test('switching to kensan keeps the team and reports mismatches', () => {
  const free = run(defaultState(), { type: 'setQuest', questId: 'free' }, put(0, 2), put(1, 216), put(2, 30));
  assert.deepEqual(classProblems(free, data), []);
  assert.equal(allowedGroup(free, data), null);
  const kensan = run(free, { type: 'setQuest', questId: 'k7' });
  assert.deepEqual(nos(kensan), [2, 216, 30, null, null]);
  assert.deepEqual(classProblems(kensan, data), [216, 30]);
  assert.equal(allowedGroup(kensan, data), '100');
  assert.equal(allowedGroup(defaultState(), data), null);
});

test('toggling support position keeps servants', () => {
  const flip = { type: 'toggleSupportFront' };
  const back = run(riders, flip);
  const fronts = s => toInput(s, data).team.filter(m => m.front).length;
  assert.deepEqual([fronts(riders), fronts(back), fronts(run(back, flip))], [2, 3, 2]);
  assert.deepEqual(back.slots, riders.slots);
  assert.equal(toInput(back, data).support.front, false);
});

test('numeric inputs', () => {
  const cost = value => run(defaultState(), { type: 'setCostCap', value }).costCap;
  const bond = value => run(defaultState(), { type: 'setFreeBond', value }).freeBond;
  for (const bad of ['', '  ', 'abc', -5, NaN, null, undefined, Infinity]) assert.deepEqual([bad, cost(bad), bond(bad)], [bad, 118, 3797]);
  assert.deepEqual([cost('113'), cost(99.9), cost(5000), bond('700'), bond(1e7)], [113, 99, 999, 700, 99999]);
  assert.deepEqual([cost('１１３'), cost('0x10'), cost('1e2'), cost('0'), bond('0')], [113, 118, 118, 0, 3797]);
});

test('enabled CEs', () => {
  const s = run(defaultState(), { type: 'toggleCe', no: 330 }, { type: 'toggleCe', no: 9000 });
  assert.deepEqual(toInput(s, data).enabledCes, MANA.filter(n => n !== 330));
  assert.deepEqual(toInput(run(s, { type: 'toggleCe', no: 330 }, { type: 'toggleCe', no: 9000 }), data).enabledCes, [...MANA, 9000]);
  const later = { ...data, ces: [...data.ces, { ...mini.ces[0], no: 9001 }] };
  assert.equal(toInput(s, later).enabledCes.includes(9001), true);
});

test('a whole CE group can be turned off and on', () => {
  const group = name => ({ type: 'toggleCeGroup', group: name });
  const none = run(defaultState(), group('campaign'));
  assert.deepEqual(toInput(none, data).enabledCes, MANA);
  assert.deepEqual(toInput(run(none, group('campaign')), data).enabledCes, [...MANA, 9000]);
  // Partly on counts as on, so the first press turns the rest off.
  const partly = run(defaultState(), { type: 'toggleCe', no: 330 }, group('mana'));
  assert.deepEqual(toInput(partly, data).enabledCes, [9000]);
  assert.deepEqual(run(defaultState(), group('nope')), defaultState());
});

test('CEs turned off before the campaign group was on by default stay off', () => {
  const old = { ...riders, disabledMana: [330], enabledCampaign: [] };
  delete old.disabledCes;
  assert.deepEqual(load(memory({ [KEY]: JSON.stringify(old) }), data).disabledCes, [330]);
});

test('pinned support', () => {
  const pin = ces => ({ type: 'pinSupport', ces });
  const two = run(riders, pin([2142, 330]));
  assert.deepEqual(toInput(two, data).support.pinned, [330, 2142]);
  assert.equal(run(two, { type: 'setQuest', questId: 'free' }).pinned, null);
  assert.equal(run(two, { type: 'toggleSupportGrand' }).pinned, null);
  assert.deepEqual(run(two, { type: 'setQuest', questId: 'k1' }).pinned, [330, 2142]);
  assert.deepEqual(run(riders, pin([330]), { type: 'toggleSupportGrand' }).pinned, [330]);
  assert.deepEqual(run(riders, pin([])).pinned, []);
  assert.equal(run(two, pin(null)).pinned, null);
  assert.deepEqual(run(riders, pin([330, 330])).pinned, [330]);
  for (const bad of [[330, 910, 2142], [99999], [9000]]) assert.equal(run(riders, pin(bad)).pinned, null);
});

test('save then load gives the same state', () => {
  const s = run(riders, toggle(1, 'star'), toggle(3, 'bond15'), { type: 'pinSupport', ces: [330] }, { type: 'toggleCe', no: 910 },
    { type: 'toggleCe', no: 9000 }, { type: 'toggleCostume' }, { type: 'setCostCap', value: 113 }, { type: 'toggleSupportFront' });
  const storage = memory();
  save(s, storage);
  assert.deepEqual(load(storage, data), s);
});

test('load drops unknown servants and CEs', () => {
  const storage = memory();
  const slots = structuredClone(riders.slots);
  slots[0].no = 99999;
  slots[3].no = 108;
  save({ ...riders, slots, pinned: [330, 77777], disabledCes: [330, 77777, 9000] }, storage);
  const s = load(storage, data);
  assert.deepEqual(nos(s), [null, 108, 24, null, 27]);
  assert.deepEqual(grands(s), [108]);
  assert.deepEqual([s.pinned, s.disabledCes], [null, [330, 9000]]);
});

test('load falls back on bad storage', () => {
  const fresh = defaultState();
  for (const text of ['{oops', 'null', '5', '[]', '"x"']) assert.deepEqual(load(memory({ [KEY]: text }), data), fresh, text);
  const wrong = { questId: 7, freeBond: 'x', costCap: {}, slots: 'abc', supportFront: 1, supportGrand: 'no', pinned: 'x', disabledCes: 5, disabledMana: {}, allowCostume: 0, lang: 3 };
  assert.deepEqual(load(memory({ [KEY]: JSON.stringify(wrong) }), data), fresh);
  const oddSlots = { slots: [5, { no: '30' }, { no: 30, grand: 'yes', star: 1 }, null, null, { no: 2 }] };
  assert.deepEqual(load(memory({ [KEY]: JSON.stringify(oddSlots) }), data).slots,
    [null, null, { no: 30, grand: true, receives: true, bond15: false, star: false }, null, null]);
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(load(broken, data), fresh);
  assert.doesNotThrow(() => save(fresh, broken));
  assert.deepEqual(load(undefined, data), fresh);
  assert.doesNotThrow(() => save(fresh, undefined));
});
