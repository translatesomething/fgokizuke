import { ceName, className, servantName, t } from './i18n.js';
import { FREE, KENSAN, groupOf } from './quests.js';
import { allowedGroup } from './state.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value).replace(/[&<>"']/g, c => ENTITIES[c]);
const number = n => n.toLocaleString('en-US');
const percent = pct => `${pct / 10}%`;
const bonus = pct => `+${percent(pct)}`;
const pressed = on => `aria-pressed="${on ? 'true' : 'false'}"`;
const servantOf = (data, no) => data.servants.find(s => s.no === no);
const ceOf = (data, no) => data.ces.find(c => c.no === no);

// The number shows through when the picture cannot be loaded (see app.js).
const picture = (item, kind) =>
  `<span class="pic pic-${kind}" data-label="${item.no}"><img src="${esc(item.face)}" alt="" loading="lazy" width="64" height="64"></span>`;

// Labels look like "+20% · Rider"; what follows the dot is who the CE works for.
function ceScope(ce, lang) {
  const [, scope = ce.label[lang]] = ce.label[lang].split(' · ');
  return ce.own === ce.sup ? scope : scope.replace(/\s*\([^)]*\)$/, '');
}

const ceAmount = (ce, side, lang) => (ce.flat ? t(lang, 'flatBond', { n: ce.flat }) : bonus(ce[side]));

function ceCard(ce, side, lang, note = '') {
  return `<li class="ce">${picture(ce, 'ce')}<span class="ce-text"><span class="ce-effect"><b>${ceAmount(ce, side, lang)}</b> ${esc(ceScope(ce, lang))}</span><span class="ce-name">${esc(ceName(ce, lang))}</span>${note ? `<span class="ce-note">${note}</span>` : ''}</span></li>`;
}

// Several servants share a name, so within a team a repeated name also gets its class and number.
function teamName(no, state, data) {
  const { lang } = state;
  const servant = servantOf(data, no);
  const name = servantName(servant, lang);
  const twins = state.slots.filter(s => s && servantName(servantOf(data, s.no), lang) === name);
  return twins.length > 1 ? t(lang, 'twin', { name, class: className(servant.classTrait, lang), no }) : name;
}

const select = (action, label, options, current) =>
  `<label class="field"><span>${label}</span><select data-action="${action}">${options
    .map(([value, text]) => `<option value="${esc(value)}"${String(value) === String(current) ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;

const numberField = (action, label, value) =>
  `<label class="field field-number"><span>${label}</span><input type="text" inputmode="numeric" autocomplete="off" maxlength="5" data-action="${action}" value="${value}"></label>`;

export function renderHeader({ lang }, data) {
  const other = lang === 'ja' ? ['en', 'EN', 'English'] : ['ja', '日本語', '日本語'];
  const date = data ? `<p class="date">${t(lang, 'dataDate', { date: esc(data.generatedAt.slice(0, 10)) })}</p>` : '';
  return `<h1>${t(lang, 'title')}</h1>${date}<button type="button" class="quiet" data-focus="lang" data-action="setLang" data-lang="${other[0]}" lang="${other[0]}" aria-label="${other[2]}">${other[1]}</button>`;
}

export function renderFooter({ lang }) {
  const link = (href, text) => `<a href="${href}" rel="noopener">${text}</a>`;
  return `<p>${t(lang, 'credits', {
    atlas: link('https://atlasacademy.io/', 'Atlas Academy'),
    appmedia: link('https://appmedia.jp/fategrandorder/78082742', 'AppMedia'),
  })}</p><p>${t(lang, 'disclaimer')}</p>`;
}

export function renderQuestBar(state) {
  const { lang } = state;
  const quests = [
    ...KENSAN.map(q => [q.id, t(lang, 'questOption', { name: q.name, bond: number(q.bond) })]).reverse(),
    [FREE.id, t(lang, 'freeQuest')],
  ];
  const bond = state.questId === FREE.id ? numberField('setFreeBond', t(lang, 'bondPerRun'), state.freeBond) : '';
  return `${select('setQuest', t(lang, 'quest'), quests, state.questId)}${bond}${numberField('setCostCap', t(lang, 'costLimit'), state.costCap)}<button type="button" data-action="openCeList">${t(lang, 'ceListButton')}</button>`;
}

// The buttons are short enough for a phone; the legend under the team says what they mean.
const FLAGS = { grand: 'Grand', star: 'Star', receives: 'Cap', bond15: 'Bond15' };

function flagButton(index, key, on, lang) {
  const id = FLAGS[key];
  return `<button type="button" class="flag flag-${key}" data-action="toggle" data-index="${index}" data-key="${key}" ${pressed(on)} aria-label="${t(lang, `flag${id}`)}" title="${t(lang, `flag${id}Help`)}">${t(lang, `short${id}`)}</button>`;
}

function legend(state) {
  const { lang } = state;
  const ids = Object.values(FLAGS).filter(id => id !== 'Grand' || state.questId !== FREE.id);
  return `<dl class="legend">${ids.map(id => `<div><dt>${t(lang, `short${id}`)}</dt><dd>${t(lang, `flag${id}Help`)}</dd></div>`).join('')}</dl>`;
}

function servantCell(slot, index, state, data) {
  const { lang } = state;
  if (!slot) {
    return `<li class="cell cell-empty"><button type="button" data-action="openPicker" data-index="${index}"><span class="plus" aria-hidden="true">+</span>${t(lang, 'addServant')}</button></li>`;
  }
  const servant = servantOf(data, slot.no);
  const name = esc(servantName(servant, lang));
  const isKensan = state.questId !== FREE.id;
  const meta = t(lang, 'servantMeta', { class: className(servant.classTrait, lang), no: servant.no, cost: servant.cost });
  const flags = [
    isKensan ? flagButton(index, 'grand', slot.grand, lang) : '',
    flagButton(index, 'star', slot.star, lang),
    flagButton(index, 'receives', !slot.receives, lang),
    flagButton(index, 'bond15', slot.bond15, lang),
  ].join('');
  return `<li class="cell${isKensan && slot.grand ? ' cell-grand' : ''}">
<button type="button" class="who" data-action="openPicker" data-index="${index}" aria-label="${t(lang, 'changeServant', { name })}">${picture(servant, 'servant')}<span class="who-text"><span class="who-name">${name}</span><span class="who-meta">${meta}</span></span></button>
<button type="button" class="remove" data-action="clearSlot" data-index="${index}" aria-label="${t(lang, 'removeServant', { name })}">×</button>
<div class="flags">${flags}</div></li>`;
}

function supportCell(state) {
  const { lang, pinned } = state;
  const isKensan = state.questId !== FREE.id;
  const ces = pinned === null ? 'supportAuto' : pinned.length ? 'supportPinned' : 'supportNone';
  const grand = isKensan
    ? `<button type="button" class="flag flag-grand" data-action="toggleSupportGrand" ${pressed(state.supportGrand)} aria-label="${t(lang, 'flagGrand')}">${t(lang, 'shortGrand')}</button>` : '';
  return `<li class="cell cell-support${isKensan && state.supportGrand ? ' cell-grand' : ''}"><p class="support-title">${t(lang, 'support')}</p>
<button type="button" class="support-ces" data-action="openSupport" aria-label="${t(lang, 'supportCes')}">${t(lang, ces)}</button>
<div class="flags">${grand}<button type="button" class="flag flag-move" data-action="toggleSupportFront">${t(lang, state.supportFront ? 'supportToBack' : 'supportToFront')}</button></div></li>`;
}

export function renderTeam(state, data) {
  const { lang } = state;
  const cells = state.slots.map((slot, i) => servantCell(slot, i, state, data));
  const frontSlots = state.supportFront ? 2 : 3;
  const front = cells.slice(0, frontSlots);
  const back = cells.slice(frontSlots);
  (state.supportFront ? front : back).push(supportCell(state));
  const group = allowedGroup(state, data);
  const heading = group ? t(lang, 'teamOf', { class: className(group, lang) }) : t(lang, 'team');
  const row = (name, label, items) =>
    `<div class="row" data-part="${name}"><h3>${t(lang, label)}</h3><ul>${items.join('')}</ul></div>`;
  return `<h2>${heading}</h2>${row('front', 'frontRow', front)}${row('back', 'backRow', back)}${legend(state)}`;
}

const message = text => `<p class="message" role="status">${text}</p>`;

function errorText({ state, data, result, problems }) {
  const { lang } = state;
  if (problems.length) {
    return t(lang, 'errorClass', { names: problems.map(no => esc(teamName(no, state, data))).join(t(lang, 'nameJoin')) });
  }
  switch (result.error) {
    case 'EMPTY': return t(lang, 'errorEmpty');
    case 'SERVANT_COST': return t(lang, 'errorServantCost', { x: result.servantCost, y: state.costCap });
    case 'NO_RECEIVER': return t(lang, 'errorNoReceiver');
    default: return null;
  }
}

function supportWho(state, data) {
  const { lang } = state;
  const group = allowedGroup(state, data);
  if (group === null) return t(lang, 'anyServant');
  return t(lang, state.supportGrand ? 'anyGrand' : 'anyOfClass', { class: className(group, lang) });
}

function tabs(options, active, lang) {
  return `<div class="tabs" role="group" aria-label="${t(lang, 'tabs')}">${options.map(o => {
    const also = o.ids.slice(1).map(id => `<span class="also">${t(lang, 'also', { tab: t(lang, `tab_${id}`) })}</span>`).join('');
    return `<button type="button" data-action="showOption" data-id="${o.ids[0]}" ${pressed(o === active)}><span>${t(lang, `tab_${o.ids[0]}`)}</span><b>${number(o.total)}</b>${also}</button>`;
  }).join('')}</div>`;
}

function ceGroup(part, title, nos, side, { state, data }, extra = '') {
  const list = nos.length
    ? `<ul class="ces">${nos.map(no => ceCard(ceOf(data, no), side, state.lang)).join('')}</ul>`
    : `<p class="none">${t(state.lang, 'noCe')}</p>`;
  return `<section class="group group-${part}" data-part="${part}"><h3>${title}</h3>${extra}${list}</section>`;
}

// The two CEs on the user's own Grand, which other players also get when they borrow it.
function grandGroup({ paid, free, onGrand }, vm) {
  const { state, data } = vm;
  const { lang } = state;
  const name = esc(teamName(state.slots.find(s => s?.grand).no, state, data));
  const slot = (label, no) => {
    if (no === null) return '';
    const ce = ceOf(data, no);
    const note = ce.own === ce.sup ? '' : t(lang, 'forBorrowers', { pct: bonus(ce.sup) });
    return `<div><h4>${t(lang, label)}</h4><ul class="ces">${ceCard(ce, 'own', lang, note)}</ul></div>`;
  };
  const rest = paid.filter(no => no !== onGrand);
  return `<section class="group group-grand" data-part="grand"><h3>${t(lang, 'onGrand', { name })}</h3>${slot('freeSlot', free[0])}${slot('normalSlot', onGrand)}<p class="note">${t(lang, 'onGrandHint')}</p></section>${rest.length ? ceGroup('paid', t(lang, 'otherSlots'), rest, 'own', vm) : ''}`;
}

function stageHint(row, lang) {
  if (row.costumeOnly) return t(lang, 'costumeRequired');
  if (!row.stages) return '';
  return row.stages.length ? t(lang, 'stageUse', { n: row.stages.join(t(lang, 'stageJoin')) }) : t(lang, 'costumeOff');
}

function bondRow(row, scale, vm) {
  const { state, data } = vm;
  const { lang } = state;
  const slot = state.slots.find(s => s?.no === row.no);
  const name = esc(teamName(row.no, state, data));
  const open = vm.openParts.includes(row.no);
  const star = slot.star ? '<span class="star" aria-hidden="true">★</span>' : '';
  const hint = stageHint(row, lang);
  if (!slot.receives) {
    return `<li class="bond bond-capped"><div class="bond-head">${picture(servantOf(data, row.no), 'servant')}<span class="bond-name">${name}</span><span class="bond-value">${t(lang, 'flagCap')}</span></div></li>`;
  }
  const flat = row.parts.reduce((sum, p) => sum + (p.flat ?? 0), 0);
  const bar = row.parts.map(p => `<i class="part-${p.from}" style="width:${(p.pct / scale * 100).toFixed(2)}%"></i>`).join('');
  const parts = row.parts.map(p => {
    const ce = ceOf(data, p.ce);
    return `<li>${picture(ce, 'ce')}<b>${ceAmount(ce, p.from === 'own' ? 'own' : 'sup', lang)}</b><span>${esc(ceName(ce, lang))}</span><span class="from from-${p.from}">${t(lang, p.from === 'own' ? 'ownPart' : 'supportPart')}</span></li>`;
  }).join('');
  const detail = open ? `<ul class="parts" data-parts="${row.no}">${parts || `<li>${t(lang, 'noBonus')}</li>`}</ul>` : '';
  return `<li class="bond"><button type="button" class="bond-head" data-action="toggleParts" data-no="${row.no}" aria-expanded="${open}">${picture(servantOf(data, row.no), 'servant')}<span class="bond-name">${name}${star}${hint ? `<span class="hint">${hint}</span>` : ''}</span><span class="bond-pct">${bonus(row.pct)}${flat ? `<span class="bond-flat">${t(lang, 'flatBond', { n: flat })}</span>` : ''}</span><span class="bond-value">${number(row.bond)}</span><span class="bar" aria-hidden="true">${bar}</span></button>${detail}</li>`;
}

// `place` tells apart the same CEs listed in different spots (see `signature` in app.js).
function supportButton(row, targetNo, vm, place) {
  const { state, data } = vm;
  const { lang } = state;
  const ces = row.support.map(no => {
    const ce = ceOf(data, no);
    return `<span class="pair-ce">${picture(ce, 'ce')}<span><b>${ceAmount(ce, 'sup', lang)}</b> ${esc(ceScope(ce, lang))}</span></span>`;
  }).join('');
  const target = targetNo === null ? '' :
    `<span class="pair-target">${esc(teamName(targetNo, state, data))} <b>${bonus(row.rows.find(r => r.no === targetNo).pct)}</b></span>`;
  const chosen = String(state.pinned) === String(row.support);
  return `<button type="button" class="pair" data-focus="${place}-${row.support}" data-action="pinSupport" data-ces="${row.support}" ${pressed(chosen)}><span class="pair-ces">${ces}</span><span class="pair-result">${target}<span class="pair-total"><b>${number(row.total)}</b> ${t(lang, 'bondUnit')}</span></span></button>`;
}

function supportSection(vm) {
  const { state, data, table, target, perServant } = vm;
  const { lang } = state;
  const people = state.slots.filter(s => s?.receives).map(s => [s.no, teamName(s.no, state, data)]);
  const single = table.single
    ? `<h4>${t(lang, 'ifSingle')}</h4>${supportButton(table.single, target, vm, 'single')}` : '';
  const each = perServant
    ? `<ul class="each">${perServant.map(({ no, row }) => `<li data-per="${no}">${supportButton(row, no, vm, `for-${no}`)}</li>`).join('')}</ul>` : '';
  return `<section class="advice" data-part="table"><div class="advice-head"><h2>${t(lang, 'tableTitle')}</h2>${select('setTarget', t(lang, 'prioritize'), [['', t(lang, 'wholeTeam')], ...people], target ?? '')}</div>
<p class="note">${t(lang, 'tableHint')}</p>
<ol class="pairs">${table.pairs.map(row => `<li>${supportButton(row, target, vm, 'row')}</li>`).join('')}</ol>${single}
<button type="button" class="quiet" data-action="togglePerServant" aria-expanded="${Boolean(perServant)}">${t(lang, 'perServant')}</button>${each}</section>`;
}

export function renderResult(vm) {
  const { state, data, result, activeId } = vm;
  const { lang } = state;
  const error = errorText(vm);
  if (error) return message(error);

  const option = result.options.find(o => o.ids.includes(activeId)) ?? result.options[0];
  const bond15 = state.slots.filter(s => s?.bond15).length;
  const scale = Math.max(1, ...option.rows.map(r => r.pct));
  const clear = state.pinned === null ? ''
    : `<button type="button" class="quiet" data-action="pinSupport" data-ces="auto">${t(lang, 'clearSupport')}</button>`;
  const own = option.own.free.length ? grandGroup(option.own, vm) : ceGroup('paid', t(lang, 'paidSlots'), option.own.paid, 'own', vm);
  return `${tabs(result.options, option, lang)}
<dl class="sums"><div><dt>${t(lang, 'totalBond')}</dt><dd class="sum-total">${number(option.total)}</dd></div><div><dt>${t(lang, 'costUsed')}</dt><dd>${option.cost}/${state.costCap}</dd></div></dl>
${bond15 ? `<p class="note">${t(lang, 'bond15Note', { pct: percent(bond15 * 250) })}</p>` : ''}
<div class="groups">${own}${ceGroup('support', t(lang, 'borrow'), option.support, 'sup', vm, `<p class="who-support">${supportWho(state, data)}</p>${clear}`)}</div>
<ul class="bonds">${option.rows.map(row => bondRow(row, scale, vm)).join('')}</ul>
${supportSection(vm)}`;
}

// Full-width letters and digits, case and Latin accents do not matter when searching.
// Only Latin accents are dropped: Japanese voicing marks tell different names apart.
const plain = text => text.normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().trim();

export function filterServants({ query = '', cls = null, rarity = null, group = null }, data) {
  const wanted = plain(query);
  const isNumber = /^\d+$/.test(wanted);
  return data.servants.filter(s =>
    (!cls || String(s.classTrait) === String(cls)) &&
    (rarity === null || s.rarity === rarity) &&
    (!group || groupOf(s.classTrait) === group) &&
    (!wanted || (isNumber ? s.no === Number(wanted) : [s.name, s.nameEn ?? ''].some(n => plain(n).includes(wanted)))));
}

const pickerGroup = (state, data, index) =>
  (state.slots.some((s, i) => s && i !== index) ? allowedGroup(state, data) : null);

export function renderPickerList({ query, cls, rarity, state, data, index }) {
  const { lang } = state;
  const found = filterServants({ query, cls, rarity, group: pickerGroup(state, data, index) }, data);
  if (!found.length) return message(t(lang, 'noServants'));
  return `<ul class="servants">${found.map(s => {
    const used = state.slots.some(slot => slot?.no === s.no);
    return `<li><button type="button" data-action="putServant" data-index="${index}" data-no="${s.no}" ${pressed(used)}>${picture(s, 'servant')}<span class="who-text"><span class="who-name">${esc(servantName(s, lang))}</span><span class="who-meta">${t(lang, 'servantMeta', { class: className(s.classTrait, lang), no: s.no, cost: s.cost })}</span>${used ? `<span class="hint">${t(lang, 'inTeam')}</span>` : ''}</span></button></li>`;
  }).join('')}</ul>`;
}

const dialogHead = (title, lang) =>
  `<header class="dialog-head"><h2 id="dialog-title">${title}</h2><button type="button" class="quiet" data-action="close">${t(lang, 'close')}</button></header>`;

export function renderPicker(view) {
  const { query, cls, rarity, state, data, index } = view;
  const { lang } = state;
  const group = pickerGroup(state, data, index);
  const classes = new Map();
  for (const s of data.servants) {
    if (!group || groupOf(s.classTrait) === group) classes.set(s.classTrait, className(s.classTrait, lang));
  }
  const classOptions = [['', t(lang, 'allClasses')], ...[...classes].sort((a, b) => a[0] - b[0])];
  const rarities = [['', t(lang, 'allRarities')], ...[5, 4, 3, 2, 1, 0].map(n => [n, `★${n}`])];
  return `${dialogHead(t(lang, 'pickerTitle'), lang)}
<div class="filters"><label class="field field-search"><span>${t(lang, 'search')}</span><input type="search" autocomplete="off" data-action="search" value="${esc(query)}"></label>
${classes.size > 1 ? select('filterClass', t(lang, 'classFilter'), classOptions, cls ?? '') : ''}${select('filterRarity', t(lang, 'rarityFilter'), rarities, rarity ?? '')}</div>
${group ? `<p class="note">${t(lang, 'onlyClass', { class: className(group, lang) })}</p>` : ''}
<div id="picker-list">${renderPickerList(view)}</div>`;
}

const ceButton = (ce, side, attrs, lang) =>
  `<li><button type="button" class="ce-toggle" ${attrs}>${picture(ce, 'ce')}<span class="ce-text"><span class="ce-effect"><b>${ceAmount(ce, side, lang)}</b> ${esc(ceScope(ce, lang))}</span><span class="ce-name">${esc(ceName(ce, lang))}</span></span></button></li>`;

export function renderCeList(state, data) {
  const { lang } = state;
  const on = ce => !state.disabledCes.includes(ce.no);
  const switchAll = group => {
    const anyOn = data.ces.some(c => c.group === group && on(c));
    return `<button type="button" class="quiet" data-action="toggleCeGroup" data-group="${group}">${t(lang, anyOn ? 'turnAllOff' : 'turnAllOn')}</button>`;
  };
  const list = (group, title) => `<div class="list-head"><h3>${t(lang, title)}</h3>${switchAll(group)}</div><ul class="ce-toggles">${data.ces.filter(c => c.group === group)
    .map(ce => ceButton(ce, 'own', `data-action="toggleCe" data-no="${ce.no}" ${pressed(on(ce))}`, lang)).join('')}</ul>`;
  return `${dialogHead(t(lang, 'ceListTitle'), lang)}<p class="note">${t(lang, 'ceListHint')}</p>
<p class="costumes"><button type="button" class="flag" data-action="toggleCostume" ${pressed(state.allowCostume)}>${t(lang, 'costumes')}</button> ${t(lang, 'costumesHint')}</p>
${list('mana', 'ceMana')}${list('campaign', 'ceCampaign')}`;
}

export function renderSupportPicker(state, data) {
  const { lang, pinned } = state;
  const slots = state.questId !== FREE.id && state.supportGrand ? 2 : 1;
  const worn = pinned ?? [];
  const after = no => {
    if (worn.includes(no)) return worn.filter(n => n !== no);
    return slots === 1 ? [no] : [...worn, no].sort((a, b) => a - b);
  };
  const button = ce => {
    const full = slots > 1 && worn.length >= slots && !worn.includes(ce.no);
    return ceButton(ce, 'sup', `data-focus="ce-${ce.no}" data-action="pinSupport" data-ces="${after(ce.no)}" ${pressed(worn.includes(ce.no))}${full ? ' disabled' : ''}`, lang);
  };
  return `${dialogHead(t(lang, 'supportPickerTitle'), lang)}<p class="note">${t(lang, 'supportPickerHint', { n: slots })}</p>
<p class="choices"><button type="button" class="flag" data-action="pinSupport" data-ces="auto" ${pressed(pinned === null)}>${t(lang, 'letToolChoose')}</button><button type="button" class="flag" data-action="pinSupport" data-ces="" ${pressed(pinned?.length === 0)}>${t(lang, 'supportNone')}</button></p>
<ul class="ce-toggles">${data.ces.filter(c => c.group === 'mana').map(button).join('')}</ul>`;
}

export const renderLoading = lang => message(t(lang, 'loading'));

export const renderLoadError = lang =>
  `<div class="message" role="alert"><p>${t(lang, 'loadError')}</p><button type="button" data-action="retry">${t(lang, 'retry')}</button></div>`;
