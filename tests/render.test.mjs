import test from 'node:test';
import assert from 'node:assert/strict';
import { bestSupportPerServant, solve, supportTable } from '../site/js/engine.js';
import { STRINGS, ceName, className, servantName, t } from '../site/js/i18n.js';
import {
  filterServants, renderCeList, renderFooter, renderHeader, renderLoadError, renderPicker, renderQuestBar,
  renderResult, renderSupportPicker, renderTeam,
} from '../site/js/render.js';
import { classProblems, defaultState, reduce, toInput } from '../site/js/state.js';
import { mini } from './helpers.mjs';

const run = (state, ...actions) => actions.reduce((s, a) => reduce(s, a, mini), state);
const teamOf = (nos, from = defaultState()) => run(from, ...nos.map((no, index) => ({ type: 'putServant', index, no })));
const toggle = (index, key) => ({ type: 'toggle', index, key });
const riders = teamOf([30, 108, 24, 23, 27]);
const free = run(defaultState(), { type: 'setQuest', questId: 'free' });
const mixed = teamOf([2, 216, 385, 30, 24], free);

function vm(state, { data = mini, activeId = 'total', target = null, showPerServant = false, openParts = [] } = {}) {
  const input = toInput(state, data);
  const result = solve(input, data);
  const active = result.options.find(o => o.ids.includes(activeId)) ?? result.options[0];
  const own = active && [...active.own.paid, ...active.own.free];
  return {
    state, data, result, activeId, target, openParts,
    table: active ? supportTable(input, data, own, target) : null,
    perServant: active && showPerServant ? bestSupportPerServant(input, data, own) : null,
    problems: classProblems(state, data),
  };
}
const has = (html, ...texts) => texts.forEach(x => assert.ok(html.includes(x), `missing: ${x}`));
const hasNot = (html, ...texts) => texts.forEach(x => assert.ok(!html.includes(x), `unexpected: ${x}`));
const section = (html, name) => html.split(`data-part="${name}"`)[1]?.split(/data-part="|<\/section>/)[0] ?? '';
const count = (html, text) => html.split(text).length - 1;

test('both languages have the same keys and parameters', () => {
  const params = s => (s.match(/\{\w+\}/g) ?? []).sort();
  assert.deepEqual(Object.keys(STRINGS.en).sort(), Object.keys(STRINGS.ja).sort());
  for (const key of Object.keys(STRINGS.en)) {
    assert.ok(STRINGS.en[key].trim() && STRINGS.ja[key].trim(), key);
    assert.deepEqual(params(STRINGS.en[key]), params(STRINGS.ja[key]), key);
  }
  assert.throws(() => t('en', 'nope'));
  assert.equal(t('en', 'errorServantCost', { x: 5, y: 4 }), 'Servants alone cost 5, over the limit of 4.');
});

test('names fall back to the Japanese name', () => {
  assert.equal(servantName({ name: 'マルタ', nameEn: 'Martha' }, 'en'), 'Martha');
  assert.equal(servantName({ name: 'マルタ', nameEn: 'Martha' }, 'ja'), 'マルタ');
  assert.equal(ceName({ name: '礼装' }, 'en'), '礼装');
  assert.equal(className(103, 'en'), 'Rider');
  assert.equal(className('extra1', 'ja'), 'エクストラⅠ');
});

test('grand result shows totals, slots and each servant', () => {
  const html = renderResult(vm(riders));
  has(html, '51,306', '106/118', '+110%', '+70%', '11,185', 'Highest total', 'Any Rider Grand');
  assert.equal(count(section(html, 'grand'), '<img'), 2);
  assert.equal(count(section(html, 'paid'), '<img'), 4);
  has(section(html, 'grand'), 'On your Grand: Martha', 'Grand slot (0 cost)', 'Secret Mission', 'Normal slot', 'Chaldea Teatime', 'borrow');
  has(section(html, 'paid'), 'Other servants');
  assert.equal(count(section(html, 'support'), '<img'), 2);
  has(section(html, 'support'), 'Borrow a support wearing', '+15%', '+20%', 'Rider');
});

test('a Grand alone, or with no cost left, shows only the slots in use', () => {
  const alone = renderResult(vm(teamOf([30])));
  assert.equal(count(section(alone, 'grand'), '<img'), 2);
  hasNot(alone, 'Other servants');
  const noCost = renderResult(vm(run(riders, { type: 'setCostCap', value: 46 })));
  assert.equal(count(section(noCost, 'grand'), '<img'), 1);
  hasNot(noCost, 'Other servants', 'Normal slot');
});

test('own Teatime reads 5%, support Teatime 15%', () => {
  const html = renderResult(vm(riders));
  has(section(html, 'grand'), '<b>+5%</b>', '+15% for borrowers');
  assert.equal(count(html, 'for borrowers'), 1);
  hasNot(section(html, 'grand') + section(html, 'paid'), '<b>+15%</b>');
});

test('Japanese result has no leftover English', () => {
  const html = renderResult(vm(run(riders, { type: 'setLang', lang: 'ja' }), { showPerServant: true, openParts: [30] }));
  has(html, '合計最大', 'グランド枠（コスト0）', '秩序 + 善', 'マルタ', 'ライダーのグランドなら誰でも');
  hasNot(html, 'Highest total', 'Martha', 'Lawful', 'Whole team', 'Rider');
});

test('support table shows the target percentage and the team total', () => {
  const html = section(renderResult(vm(riders, { target: 108 })), 'table');
  const first = html.split('data-action="pinSupport"')[1];
  has(first, 'data-ces="2142,2583"', '+75%', '48,497');
  has(html, 'If they only have 1 bond CE', 'Prioritize', 'Whole team');
  hasNot(section(renderResult(vm(mixed)), 'table'), 'If they only have 1 bond CE');
});

test('normal quest result', () => {
  const html = renderResult(vm(mixed));
  has(html, 'Use ascension 1', 'Also: Balanced', 'Any servant', '35,199', 'Normal slots');
  hasNot(html, 'Grand slot', 'On your Grand');
});

test('several usable ascensions read naturally', () => {
  const forms = [{ kind: 'ascension', stages: [1], hits: [] }, { kind: 'ascension', stages: [2, 3], hits: [2124] }];
  const data = { ...mini, servants: mini.servants.map(s => (s.no === 385 ? { ...s, forms } : s)) };
  const team = teamOf([385], free);
  has(renderResult(vm(team, { data })), 'Use ascension 2 or 3');
  has(renderResult(vm(run(team, { type: 'setLang', lang: 'ja' }), { data })), '第2または第3再臨にする');
});

test('a normal support on a grand quest still has to be the right class', () => {
  has(renderResult(vm(run(riders, { type: 'toggleSupportGrand' }))), 'Any Rider servant');
});

test('per-servant advice and bond breakdown open on demand', () => {
  assert.equal(count(renderResult(vm(riders)), 'data-per='), 0);
  assert.equal(count(renderResult(vm(riders, { showPerServant: true })), 'data-per='), 5);
  assert.equal(count(renderResult(vm(riders)), 'data-parts='), 0);
  has(renderResult(vm(riders, { openParts: [108] })), 'data-parts="108"');
});

test('a servant at the bond cap shows no bond number', () => {
  has(renderResult(vm(run(riders, toggle(1, 'receives')))), 'At bond cap');
});

test('bond 15 bonus is mentioned', () => {
  has(renderResult(vm(run(riders, toggle(0, 'bond15')))), '+25%', 'Bond 15');
  hasNot(renderResult(vm(riders)), 'Bond 15');
});

test('pinned support offers a way back', () => {
  hasNot(renderResult(vm(riders)), 'Clear support');
  has(renderResult(vm(run(riders, { type: 'pinSupport', ces: [330] }))), 'Clear support');
});

test('class problems replace the result', () => {
  const html = renderResult(vm(run(mixed, { type: 'setQuest', questId: 'k7' })));
  has(html, 'Grand quests allow one class only. Not allowed:', 'Jeanne d&#39;Arc');
  hasNot(html, 'Highest total', 'data-part="paid"');
});

test('errors', () => {
  has(renderResult(vm(defaultState())), 'Pick at least one servant to start.');
  has(renderResult(vm(run(mixed, { type: 'setCostCap', value: 63 }))), 'Servants alone cost 64, over the limit of 63.');
  const capped = run(riders, ...[0, 1, 2, 3, 4].map(i => toggle(i, 'receives')));
  has(renderResult(vm(capped)), 'Everyone on the team is at their bond cap.');
  has(renderLoadError('en'), 'Could not load the data.', 'Retry');
  has(renderLoadError('ja'), 'データを読み込めませんでした。', '再試行');
});

test('names from the data are escaped everywhere', () => {
  const bad = '<img src=x onerror=1>';
  const data = {
    ...mini,
    servants: mini.servants.map(s => ({ ...s, name: bad, nameEn: bad, face: `${s.face}"${bad}` })),
    ces: mini.ces.map(c => ({ ...c, name: bad, nameEn: bad, label: { en: `+20% · ${bad}`, ja: bad } })),
  };
  const pages = [
    renderTeam(riders, data),
    renderResult(vm(riders, { data, target: 108, showPerServant: true, openParts: [30, 108] })),
    renderResult(vm(run(mixed, { type: 'setQuest', questId: 'k7' }), { data })),
    renderPicker({ query: bad, cls: null, rarity: null, state: riders, data, index: 0 }),
    renderCeList(riders, data),
    renderSupportPicker(riders, data),
  ];
  pages.forEach((html, i) => assert.ok(!html.includes('<img src=x'), `page ${i}`));
});

test('team shows both rows, the support and the flags', () => {
  const html = renderTeam(riders, mini);
  has(html, 'Front row', 'Back row', 'Martha', 'Support');
  assert.equal(count(html, 'data-key="grand"'), 5);
  assert.equal(count(renderTeam(mixed, mini), 'data-key="grand"'), 0);
  assert.equal(count(renderTeam(defaultState(), mini), 'data-action="openPicker"'), 5);
  const [front, back] = [html, renderTeam(run(riders, { type: 'toggleSupportFront' }), mini)].map(h => section(h, 'front'));
  assert.deepEqual([count(front, 'data-action="openPicker"'), count(back, 'data-action="openPicker"')], [2, 3]);
});

test('same-named servants on a team are told apart', () => {
  const data = { ...mini, servants: mini.servants.map(s => ([30, 24].includes(s.no) ? { ...s, nameEn: 'Twin' } : s)) };
  has(renderResult(vm(riders, { data })), 'Twin (Rider 30)', 'Twin (Rider 24)');
});

test('quest bar', () => {
  has(renderQuestBar(riders), '冠位研鑽戦 Ⅶ', 'value="118"', '4,748');
  hasNot(renderQuestBar(riders), 'data-action="setFreeBond"');
  has(renderQuestBar(free), 'data-action="setFreeBond"', 'value="3797"', 'Free quest');
  has(renderQuestBar(run(free, { type: 'setLang', lang: 'ja' })), 'フリークエスト');
});

test('filterServants', () => {
  const extra = { ...mini.servants[0], no: 70, name: 'スカサハ', nameEn: 'Scáthach', classTrait: 101, rarity: 5 };
  const data = { ...mini, servants: [...mini.servants, extra] };
  const find = o => filterServants({ query: '', cls: null, rarity: null, group: null, ...o }, data).map(s => s.no);
  assert.deepEqual(find({ query: 'スカサハ' }), [70]);
  assert.deepEqual(find({ query: ' SCATHACH ' }), [70]);
  assert.deepEqual(find({ query: 'scáth' }), [70]);
  assert.deepEqual(find({ query: '３０' }), [30]);
  assert.deepEqual(find({ query: '3' }), []);
  assert.deepEqual(find({ query: 'マルタ' }), [30]);
  assert.deepEqual(find({ group: '103' }).sort((a, b) => a - b), [23, 24, 27, 30, 108]);
  assert.deepEqual(find({ cls: '104' }), [385]);
  assert.deepEqual(find({ cls: '101', rarity: 5 }), [70]);
  assert.equal(find({}).length, 9);
});

test('voiced kana are not confused with plain kana', () => {
  const data = { ...mini, servants: [{ ...mini.servants[0], name: 'ガレス', nameEn: 'Gareth' }] };
  assert.equal(filterServants({ query: 'カレス' }, data).length, 0);
  assert.equal(filterServants({ query: 'ガレス' }, data).length, 1);
});

test('picker', () => {
  const pick = o => renderPicker({ query: '', cls: null, rarity: null, state: riders, data: mini, index: 1, ...o });
  has(pick({}), 'Rider', '30', 'data-action="putServant"');
  hasNot(pick({}), 'data-no="216"');
  has(pick({ state: mixed }), 'data-no="216"');
  has(pick({ query: 'zzz' }), 'No servants found.');
});

test('replacing the only servant is not limited to its class', () => {
  const html = renderPicker({ query: '', cls: null, rarity: null, state: teamOf([30]), data: mini, index: 0 });
  has(html, 'data-no="216"');
});

test('flat bond is shown next to the percentage', () => {
  const portrait = { ...mini.ces[0], no: 99, cost: 5, group: 'campaign', all: true, own: 0, sup: 0, flat: 50, label: { en: '+50 pts · All', ja: '+50pt · 全員' } };
  const data = { ...mini, ces: [portrait, ...mini.ces] };
  const row = html => html.split('class="bonds"')[1].split('</li>')[0];
  has(row(renderResult(vm(mixed, { data }))), '+50 bond');
  has(row(renderResult(vm(run(mixed, { type: 'setLang', lang: 'ja' }), { data }))), '絆+50');
  hasNot(row(renderResult(vm(mixed))), '+50');
});

test('CE list and support picker', () => {
  const list = renderCeList(run(riders, { type: 'toggleCe', no: 330 }), mini);
  assert.equal(count(list, 'data-action="toggleCe"'), 22);
  assert.equal(count(list, 'data-action="toggleCe" data-no="330" aria-pressed="false"'), 1);
  has(list, 'data-action="toggleCostume"', 'data-action="toggleCeGroup" data-group="mana"', 'Turn all off');
  has(renderCeList(run(riders, { type: 'toggleCeGroup', group: 'mana' }), mini), 'Turn all on');
  const support = renderSupportPicker(run(riders, { type: 'pinSupport', ces: [330] }), mini);
  has(support, 'data-ces="330,2142"', 'data-ces=""');
  assert.equal(count(support, 'aria-pressed="true"'), 1);
});

test('header and footer', () => {
  has(renderHeader(riders, mini), 'Data: 2026-12-28', '日本語');
  has(renderHeader(run(riders, { type: 'setLang', lang: 'ja' }), mini), 'データ: 2026-12-28', 'EN');
  has(renderFooter(riders), 'atlasacademy.io', 'appmedia.jp', 'TYPE-MOON');
});
