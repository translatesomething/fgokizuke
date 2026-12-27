import test from 'node:test';
import assert from 'node:assert/strict';
import { transform, checkRegression } from '../scripts/lib/transform.mjs';

const NOW = 1_800_000_000;
const NAMES = {
  2: 'genderFemale', 100: 'classSaber', 103: 'classRider', 104: 'classCaster',
  203: 'attributeStar', 300: 'alignmentLawful', 301: 'alignmentChaotic', 303: 'alignmentGood',
  304: 'alignmentEvil', 2821: 'havingAnimalsCharacteristics', 2858: 'standardClassServant',
};
const tr = (...ids) => ids.map(id => ({ id, name: NAMES[id] ?? 'unknown' }));
const add = (ids, o = {}) => ({
  trait: tr(...ids), limitCount: -1, condType: 'none', eventId: 0,
  startedAt: NOW - 1000, endedAt: NOW + 1000, ...o,
});

function servant(o = {}) {
  return {
    collectionNo: 1, name: '名前', type: 'normal', className: 'rider', rarity: 4, cost: 12,
    traits: tr(103), traitAdd: [],
    ascensionAdd: { individuality: { ascension: {}, costume: {} } },
    extraAssets: { faces: { ascension: { 1: 'face.png' } } }, ...o,
  };
}
const forms = (ascension, costume = {}) => ({ ascensionAdd: { individuality: { ascension, costume } } });

function ce(no, { any = [], dnf = [], sval = { RateCount: 200 }, follower, flag = 'svtEquipManaExchange', quest = [] } = {}) {
  const fn = v => ({
    funcType: 'servantFriendshipUp', functvals: tr(...any), overWriteTvalsList: dnf.map(g => tr(...g)),
    funcquestTvals: quest, svals: [{ Individuality: 0, ...v }],
    ...(follower ? { followerVals: [{ Individuality: 0, ...follower }] } : {}),
  });
  return {
    collectionNo: no, name: `礼装${no}`, cost: 12, flag,
    extraAssets: { faces: { equip: { 940: `ce${no}.png` } } },
    skills: [
      { condLimitCount: 0, functions: [fn({ ...sval, RateCount: sval.RateCount ? 10 : undefined })] },
      { condLimitCount: 4, functions: [{ funcType: 'qpDropUp', svals: [{}] }, fn(sval)] },
    ],
  };
}

const run = (servants, equips, overrides = {}, extra = {}) =>
  transform({ servants, equips, servantsEn: [], equipsEn: [], overrides, now: NOW, ...extra });
const formsOf = (s, equips, overrides) => run([s], equips, overrides).data.servants[0].forms;
const ceOf = c => run([], [c]).data.ces[0];

const KEMONO = ce(1949, { any: [2821] });
const LAWFUL_GOOD = ce(2052, { dnf: [[300, 303]] });

test('traitAdd applies to single-form servant', () => {
  assert.deepEqual(formsOf(servant({ traitAdd: [add([2821])] }), [KEMONO]),
    [{ kind: 'base', stages: [], hits: [1949] }]);
});

test('expired, event and conditional traitAdd are ignored', () => {
  const traitAdd = [
    add([2821], { endedAt: NOW - 1 }),
    add([2821], { eventId: 80069 }),
    add([2821], { condType: 'questClear' }),
    add([2821], { startedAt: NOW + 1 }),
  ];
  assert.deepEqual(formsOf(servant({ traitAdd }), [KEMONO])[0].hits, []);
});

test('traitAdd with limitCount 3 only affects that key', () => {
  const s = servant({ ...forms({ 0: tr(103), 3: tr(103) }), traitAdd: [add([2821], { limitCount: 3 })] });
  assert.deepEqual(formsOf(s, [KEMONO]), [
    { kind: 'ascension', stages: [1], hits: [] },
    { kind: 'ascension', stages: [3], hits: [1949] },
  ]);
});

test('form traits replace base traits', () => {
  const s = servant({ traits: tr(103, 300, 303), ...forms({ 0: tr(103, 300) }) });
  assert.deepEqual(formsOf(s, [LAWFUL_GOOD]), [{ kind: 'ascension', stages: [1], hits: [] }]);
});

test('equal forms merge and keys map to stages', () => {
  const s = servant(forms({ 0: tr(300, 303), 1: tr(300), 2: tr(300), 3: tr(300), 4: tr(300), 9: tr(300, 303) }));
  assert.deepEqual(formsOf(s, [LAWFUL_GOOD]), [
    { kind: 'ascension', stages: [1], hits: [2052] },
    { kind: 'ascension', stages: [2, 3], hits: [] },
  ]);
});

test('costume is a separate form and an empty trait list is skipped', () => {
  const s = servant(forms({ 0: tr(300) }, { 11: [], 12: tr(300, 303) }));
  assert.deepEqual(formsOf(s, [LAWFUL_GOOD]), [
    { kind: 'ascension', stages: [1], hits: [] },
    { kind: 'costume', stages: [], hits: [2052] },
  ]);
});

test('overWriteTvalsList is OR of ANDs, functvals is OR', () => {
  const either = ce(2437, { any: [304, 203] });
  const dnf = ce(2509, { dnf: [[301, 2858], [2801200]] });
  const hits = ids => formsOf(servant({ traits: tr(...ids) }), [either, dnf, LAWFUL_GOOD])[0].hits;
  assert.deepEqual(hits([203]), [2437]);
  assert.deepEqual(hits([301]), []);
  assert.deepEqual(hits([301, 2858]), [2509]);
  assert.deepEqual(hits([2801200]), [2509]);
  assert.deepEqual(hits([300, 303, 304]), [2052, 2437]);
});

test('support value comes from followerVals and MLB skill is used', () => {
  const c = ceOf(ce(910, { sval: { RateCount: 50 }, follower: { RateCount: 150 } }));
  assert.deepEqual(
    { all: c.all, own: c.own, sup: c.sup, flat: c.flat, group: c.group, face: c.face, cost: c.cost },
    { all: true, own: 50, sup: 150, flat: 0, group: 'mana', face: 'ce910.png', cost: 12 });
  assert.deepEqual(c.label, { en: '+5% · All (support: +15%)', ja: '+5% · 全員 (サポート時 +15%)' });
});

test('flat CE', () => {
  const c = ceOf(ce(99, { sval: { AddCount: 50 }, flag: 'svtEquipCampaign' }));
  assert.deepEqual([c.own, c.sup, c.flat, c.group], [0, 0, 50, 'campaign']);
  assert.deepEqual(c.label, { en: '+50 pts · All', ja: '+50pt · 全員' });
});

test('labels join AND with + and OR with or', () => {
  assert.deepEqual(ceOf(ce(2233, { dnf: [[300, 2]] })).label, { en: '+20% · Lawful + Female', ja: '+20% · 秩序 + 女性' });
  assert.deepEqual(ceOf(ce(2437, { any: [304, 203] })).label, { en: '+20% · Evil or Star', ja: '+20% · 悪 または 星' });
  assert.equal(ceOf(ce(1565, { sval: { RateCount: 25 } })).label.en, '+2.5% · All');
});

test('unknown-only clause is matched but hidden from label', () => {
  const { data, warnings } = run([], [ce(2509, { dnf: [[301, 2858], [2801200]] })]);
  assert.deepEqual(data.ces[0].label, { en: '+20% · Chaotic + 7 Knight Classes', ja: '+20% · 混沌 + 七騎士' });
  assert.deepEqual(warnings, []);
});

test('a trait missing from the dictionary falls back to the Atlas name with a warning', () => {
  const c = ce(3000, { any: [2821] });
  c.skills[1].functions[1].functvals = [{ id: 7777, name: 'newTrait' }];
  const { data, warnings } = run([], [c]);
  assert.equal(data.ces[0].label.en, '+20% · newTrait');
  assert.match(warnings.join('\n'), /3000.*newTrait/);
});

test('event CEs, non-bond CEs and collectionNo 0 servants are excluded', () => {
  const event = ce(1514, { sval: { RateCount: 350, EventId: 80349 } });
  const other = { collectionNo: 5, name: 'x', cost: 1, flag: 'normal', skills: [{ condLimitCount: 0, functions: [{ funcType: 'addState', svals: [{}] }] }] };
  const { data } = run([servant(), servant({ collectionNo: 0 }), servant({ collectionNo: 3, type: 'enemy' })], [event, other, KEMONO]);
  assert.deepEqual(data.ces.map(c => c.no), [1949]);
  assert.deepEqual(data.servants.map(s => s.no), [1]);
});

test('servant fields, class trait and English names', () => {
  const { data } = run([servant({ collectionNo: 30 })], [KEMONO], {}, {
    servantsEn: [{ collectionNo: 30, name: 'Martha' }], equipsEn: [{ collectionNo: 1949, name: 'NFF' }],
  });
  const { forms: _, ...s } = data.servants[0];
  assert.deepEqual(s, { no: 30, name: '名前', nameEn: 'Martha', cls: 'rider', classTrait: 103, rarity: 4, cost: 12, face: 'face.png' });
  assert.equal(data.ces[0].nameEn, 'NFF');
  assert.equal(data.generatedAt, new Date(NOW * 1000).toISOString());
});

test('servant without a known class trait gets null and a warning', () => {
  const { data, warnings } = run([servant({ traits: tr(999), className: 'newClass' })], []);
  assert.equal(data.servants[0].classTrait, null);
  assert.match(warnings.join('\n'), /newClass/);
});

test('overrides add and remove traits', () => {
  const s = servant(forms({ 0: tr(300, 303), 3: tr(300) }));
  const o = { 1: { ascension3: { add: [303] }, ascension0: { remove: [303] } } };
  assert.deepEqual(formsOf(s, [LAWFUL_GOOD], o), [
    { kind: 'ascension', stages: [1], hits: [] },
    { kind: 'ascension', stages: [3], hits: [2052] },
  ]);
  assert.deepEqual(formsOf(s, [KEMONO], { 1: { '*': { add: [2821] } } }),
    [{ kind: 'ascension', stages: [1, 3], hits: [1949] }]);
});

test('unsupported condition throws with the CE number', () => {
  assert.throws(() => run([], [ce(4321, { quest: tr(94000) })]), /4321/);
  assert.throws(() => run([], [ce(4322, { sval: { RateCount: 200, Individuality: 5 } })]), /4322/);
});

test('checkRegression', () => {
  const d = (s, c) => ({ servants: Array(s).fill({}), ces: Array(c).fill({}) });
  assert.deepEqual(checkRegression(null, d(1, 1)), []);
  assert.deepEqual(checkRegression(d(2, 2), d(2, 3)), []);
  assert.equal(checkRegression(d(2, 2), d(1, 2)).length, 1);
  assert.equal(checkRegression(d(2, 2), d(1, 1)).length, 2);
});

test('a form attribute override replaces the attribute trait of that form', () => {
  const star = ce(2437, { any: [304, 203] });
  const gains = servant(forms({ 0: tr(200, 300), 3: tr(200, 300) }));
  gains.ascensionAdd.attribute = { ascension: { 3: 'star' }, costume: {} };
  assert.deepEqual(formsOf(gains, [star]), [
    { kind: 'ascension', stages: [1], hits: [] },
    { kind: 'ascension', stages: [3], hits: [2437] },
  ]);
  const loses = servant(forms({ 0: tr(203), 3: tr(203) }));
  loses.ascensionAdd.attribute = { ascension: { 3: 'human' }, costume: {} };
  assert.deepEqual(formsOf(loses, [star]), [
    { kind: 'ascension', stages: [1], hits: [2437] },
    { kind: 'ascension', stages: [3], hits: [] },
  ]);
});

test('a servant whose ascension lists are empty keeps a base form next to costumes', () => {
  const s = servant({ traits: tr(300, 303), ...forms({ 0: [], 1: [] }, { 11: tr(300) }) });
  assert.deepEqual(formsOf(s, [LAWFUL_GOOD]), [
    { kind: 'base', stages: [], hits: [2052] },
    { kind: 'costume', stages: [], hits: [] },
  ]);
});
