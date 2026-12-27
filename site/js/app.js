import { bestSupportPerServant, solve, supportTable } from './engine.js';
import { t } from './i18n.js';
import {
  renderCeList, renderFooter, renderHeader, renderLoadError, renderLoading, renderPicker, renderPickerList,
  renderQuestBar, renderResult, renderSupportPicker, renderTeam,
} from './render.js';
import { classProblems, defaultState, load, reduce, save, toInput } from './state.js';

const $ = id => document.getElementById(id);
const dialog = $('dialog');

// Reading `localStorage` can itself throw when the browser blocks it.
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
})();

let data = null;
let loadFailed = false;
let state = defaultState(navigator.language);
const view = {
  activeId: 'total', target: null, showPerServant: false, openParts: [],
  dialog: null, index: 0, query: '', cls: null, rarity: null,
};

// What a control is, so it can be found again after a redraw. Controls whose other data changes
// when they are used carry a fixed `data-focus` name.
const signature = ({ dataset }) => dataset.focus ?? JSON.stringify(Object.entries(dataset).sort());

// Replaces a region but keeps the keyboard where it was. A region whose text field is being
// typed in is left alone, so the caret (or a half-typed Japanese word) is never disturbed.
function paint(region, html) {
  const focused = region.contains(document.activeElement) ? document.activeElement : null;
  if (focused?.matches('input')) return;
  region.innerHTML = html;
  if (focused) focusOn(region, signature(focused));
}

// When the control is gone, the region itself takes the focus: guessing a similar button could
// make the next Enter do something the user did not ask for.
function focusOn(region, wanted) {
  const target = [...region.querySelectorAll('[data-action]')].find(el => signature(el) === wanted) ?? region;
  if (target === region) region.tabIndex = -1;
  target.focus({ preventScroll: true });
}

function resultHtml() {
  const input = toInput(state, data);
  const result = solve(input, data);
  const problems = classProblems(state, data);
  const active = result.options.find(o => o.ids.includes(view.activeId)) ?? result.options[0];
  if (!state.slots.some(s => s?.no === view.target && s.receives)) view.target = null;
  const own = active && [...active.own.paid, ...active.own.free];
  const ready = active && !problems.length;
  return renderResult({
    state, data, result, problems,
    activeId: view.activeId, target: view.target, openParts: view.openParts,
    table: ready ? supportTable(input, data, own, view.target) : null,
    perServant: ready && view.showPerServant ? bestSupportPerServant(input, data, own) : null,
  });
}

const pickerView = () => ({ ...view, state, data });
const DIALOGS = {
  picker: () => renderPicker(pickerView()),
  ces: () => renderCeList(state, data),
  support: () => renderSupportPicker(state, data),
};

function draw() {
  document.documentElement.lang = state.lang;
  document.title = t(state.lang, 'title');
  paint($('header'), renderHeader(state, data));
  paint($('footer'), renderFooter(state));
  if (!data) {
    $('result').innerHTML = loadFailed ? renderLoadError(state.lang) : renderLoading(state.lang);
    return;
  }
  paint($('quest'), renderQuestBar(state));
  paint($('team'), renderTeam(state, data));
  paint($('result'), resultHtml());
  if (view.dialog) paint(dialog, DIALOGS[view.dialog]());
}

function openDialog(kind) {
  view.dialog = kind;
  view.opener = signature(document.activeElement);
  dialog.innerHTML = DIALOGS[kind]();
  dialog.showModal();
  dialog.scrollTop = 0;
  // On a phone this would pop up the keyboard over the list.
  if (matchMedia('(pointer: fine)').matches) dialog.querySelector('[data-action="search"]')?.focus();
}

function closeDialog() {
  dialog.close();
  view.dialog = null;
  dialog.innerHTML = '';
  focusOn($('setup'), view.opener);
}

// Escape closes the dialog by itself. The event comes late, so by then another dialog may
// already be open, and that one must be left alone.
dialog.addEventListener('close', () => {
  if (!dialog.open && view.dialog) closeDialog();
});

const parseCes = text => (text === 'auto' ? null : text ? text.split(',').map(Number) : []);
const toggled = (list, item) => (list.includes(item) ? list.filter(x => x !== item) : [...list, item]);

// Things that only change what is on screen; everything else goes to the saved state.
const VIEW_ACTIONS = {
  openPicker: ({ index }) => { Object.assign(view, { index, query: '', cls: null, rarity: null }); openDialog('picker'); },
  openCeList: () => openDialog('ces'),
  openSupport: () => openDialog('support'),
  close: () => closeDialog(),
  showOption: ({ id }) => { view.activeId = id; },
  setTarget: ({ value }) => { view.target = value ? Number(value) : null; },
  togglePerServant: () => { view.showPerServant = !view.showPerServant; },
  toggleParts: ({ no }) => { view.openParts = toggled(view.openParts, no); },
  filterClass: ({ value }) => { view.cls = value || null; },
  filterRarity: ({ value }) => { view.rarity = value ? Number(value) : null; },
  retry: start,
};

function readAction({ dataset, value }) {
  const action = { ...dataset, type: dataset.action, value };
  for (const key of ['index', 'no']) if (key in dataset) action[key] = Number(dataset[key]);
  if ('ces' in dataset) action.ces = parseCes(dataset.ces);
  if (action.type === 'setQuest') action.questId = value;
  return action;
}

function run(el) {
  const action = readAction(el);
  if (VIEW_ACTIONS[action.type]) {
    VIEW_ACTIONS[action.type](action);
  } else {
    state = reduce(state, action, data);
    // Before the data is here `state` is not the saved one, and saving would wipe the user's team.
    if (data) save(state, storage);
    else view.chosenLang = state.lang;
    if (action.type === 'putServant') closeDialog();
  }
  draw();
  if (action.type === 'clearSlot') document.querySelector(`[data-action="openPicker"][data-index="${action.index}"]`).focus();
}

// The dialog also receives clicks on its own blank space, so only its rectangle tells what is outside.
// Both ends of the click must be outside, or selecting text and letting go too far would close it.
const isOutside = ({ target, clientX: x, clientY: y }) => {
  const box = dialog.getBoundingClientRect();
  return target === dialog && (x < box.left || x > box.right || y < box.top || y > box.bottom);
};
let pressedOutside = false;
document.addEventListener('pointerdown', event => { pressedOutside = isOutside(event); });

document.addEventListener('click', event => {
  if (pressedOutside && isOutside(event)) return closeDialog();
  const el = event.target.closest('button[data-action]');
  if (el) run(el);
});

document.addEventListener('input', event => {
  const el = event.target;
  if (el.dataset.action === 'search') {
    view.query = el.value;
    $('picker-list').innerHTML = renderPickerList(pickerView());
  } else if (el.dataset.action) {
    run(el);
  }
});

// On leaving a number field, show the value actually in use when what was typed was not a number.
document.addEventListener('focusout', event => {
  const values = { setCostCap: state.costCap, setFreeBond: state.freeBond };
  const { action } = event.target.dataset ?? {};
  if (action in values) event.target.value = values[action];
});

document.addEventListener('error', event => {
  if (event.target.tagName === 'IMG') event.target.parentElement.classList.add('pic-missing');
}, true);

async function start() {
  loadFailed = false;
  draw();
  try {
    const response = await fetch('data/data.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const loaded = await response.json();
    state = load(storage, loaded, navigator.language);
    if (view.chosenLang) {
      state = { ...state, lang: view.chosenLang };
      save(state, storage);
    }
    data = loaded;
  } catch {
    loadFailed = true;
  }
  draw();
}

start();
