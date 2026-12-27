import { FREE, KENSAN, groupOf } from './quests.js';

const KEY = 'fgokizuke:v1';
const SLOTS = 5;
const FLAGS = ['grand', 'receives', 'bond15', 'star'];
const LANGS = ['en', 'ja'];
const MAX_COST = 999;
const MAX_BOND = 99999;

const isQuest = id => id === FREE.id || KENSAN.some(q => q.id === id);
const isKensan = state => state.questId !== FREE.id;
const supportSlots = state => (isKensan(state) && state.supportGrand ? 2 : 1);
const servantOf = (data, no) => data.servants.find(s => s.no === no);
const cesIn = (data, group) => data.ces.filter(c => c.group === group).map(c => c.no);
const newSlot = no => ({ no, grand: false, receives: true, bond15: false, star: false });

export function defaultState(browserLang) {
  return {
    questId: 'k7',
    freeBond: FREE.bond,
    costCap: 118,
    slots: Array(SLOTS).fill(null),
    supportFront: true,
    supportGrand: true,
    pinned: null,
    disabledCes: [],
    allowCostume: true,
    lang: /^ja/i.test(browserLang ?? '') ? 'ja' : 'en',
  };
}

// Plain digits only, including the full-width ones a Japanese keyboard types.
function readNumber(value, min, max, fallback) {
  const text = String(value).normalize('NFKC').trim();
  const n = /^\d+(\.\d+)?$/.test(text) ? Math.floor(Number(text)) : NaN;
  return n >= min ? Math.min(n, max) : fallback;
}

function readPinned(state, ces, data) {
  if (!Array.isArray(ces)) return null;
  const known = cesIn(data, 'mana');
  const list = [...new Set(ces)].sort((a, b) => a - b);
  return list.length <= supportSlots(state) && list.every(no => known.includes(no)) ? list : null;
}

// A team always has exactly one Grand: the wanted one, or else the first servant.
function withOneGrand(slots, wanted = slots.findIndex(s => s?.grand)) {
  const index = slots[wanted] ? wanted : slots.findIndex(Boolean);
  return slots.map((s, i) => s && { ...s, grand: i === index });
}

const toggleIn = (list, no) => (list.includes(no) ? list.filter(n => n !== no) : [...list, no].sort((a, b) => a - b));

function putServant(state, { index, no }, data) {
  if (!(index in state.slots) || !servantOf(data, no) || state.slots[index]?.no === no) return state;
  const from = state.slots.findIndex(s => s?.no === no);
  const slots = [...state.slots];
  if (from >= 0) slots[from] = null;
  slots[index] = state.slots[from] ?? newSlot(no);
  const replacedGrand = state.slots[index]?.grand;
  return { ...state, slots: withOneGrand(slots, replacedGrand ? index : undefined) };
}

function toggleFlag(state, { index, key }) {
  if (!state.slots[index] || !FLAGS.includes(key)) return state;
  if (key === 'grand') return { ...state, slots: withOneGrand(state.slots, index) };
  return { ...state, slots: state.slots.map((s, i) => (i === index ? { ...s, [key]: !s[key] } : s)) };
}

function toggleCe(state, no, data) {
  if (!data.ces.some(c => c.no === no)) return state;
  return { ...state, disabledCes: toggleIn(state.disabledCes, no) };
}

function toggleCeGroup(state, group, data) {
  const members = cesIn(data, group);
  const others = state.disabledCes.filter(no => !members.includes(no));
  const anyOn = members.some(no => !state.disabledCes.includes(no));
  return { ...state, disabledCes: anyOn ? [...others, ...members].sort((a, b) => a - b) : others };
}

function apply(state, action, data) {
  switch (action.type) {
    case 'setQuest': return isQuest(action.questId) ? { ...state, questId: action.questId } : state;
    case 'setFreeBond': return { ...state, freeBond: readNumber(action.value, 1, MAX_BOND, state.freeBond) };
    case 'setCostCap': return { ...state, costCap: readNumber(action.value, 0, MAX_COST, state.costCap) };
    case 'putServant': return putServant(state, action, data);
    case 'clearSlot': return { ...state, slots: withOneGrand(state.slots.map((s, i) => (i === action.index ? null : s))) };
    case 'toggle': return toggleFlag(state, action);
    case 'toggleSupportFront': return { ...state, supportFront: !state.supportFront };
    case 'toggleSupportGrand': return { ...state, supportGrand: !state.supportGrand };
    case 'pinSupport': return { ...state, pinned: action.ces };
    case 'toggleCe': return toggleCe(state, action.no, data);
    case 'toggleCeGroup': return toggleCeGroup(state, action.group, data);
    case 'toggleCostume': return { ...state, allowCostume: !state.allowCostume };
    case 'setLang': return LANGS.includes(action.lang) ? { ...state, lang: action.lang } : state;
    default: return state;
  }
}

export function reduce(state, action, data) {
  const next = apply(state, action, data);
  return { ...next, pinned: readPinned(next, next.pinned, data) };
}

export function toInput(state, data) {
  const grandQuest = isKensan(state);
  const frontSlots = state.supportFront ? 2 : 3;
  return {
    base: grandQuest ? KENSAN.find(q => q.id === state.questId).bond : state.freeBond,
    costCap: state.costCap,
    grandQuest,
    team: state.slots.map((s, i) => s && { ...s, front: i < frontSlots }).filter(Boolean),
    enabledCes: data.ces.map(c => c.no).filter(no => !state.disabledCes.includes(no)),
    allowCostume: state.allowCostume,
    support: { front: state.supportFront, grand: grandQuest && state.supportGrand, pinned: state.pinned },
  };
}

export function allowedGroup(state, data) {
  const grand = isKensan(state) && state.slots.find(s => s?.grand);
  return grand ? groupOf(servantOf(data, grand.no).classTrait) : null;
}

export function classProblems(state, data) {
  const group = allowedGroup(state, data);
  if (group === null) return [];
  return state.slots.filter(s => s && groupOf(servantOf(data, s.no).classTrait) !== group).map(s => s.no);
}

export function save(state, storage) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage can be full or blocked; the page still works, it just forgets.
  }
}

function readSlots(saved, data) {
  const seen = new Set();
  const slots = Array.from({ length: SLOTS }, (_, i) => {
    const s = Array.isArray(saved) ? saved[i] : null;
    if (!s || !servantOf(data, s.no) || seen.has(s.no)) return null;
    seen.add(s.no);
    const slot = newSlot(s.no);
    for (const key of FLAGS) if (typeof s[key] === 'boolean') slot[key] = s[key];
    return slot;
  });
  return withOneGrand(slots);
}

// Whatever is stored may be old or damaged, so each field is checked and falls back on its own.
export function load(storage, data, browserLang) {
  const state = defaultState(browserLang);
  let saved;
  try {
    saved = JSON.parse(storage.getItem(KEY));
  } catch {
    return state;
  }
  if (!saved || typeof saved !== 'object') return state;

  const flag = key => (typeof saved[key] === 'boolean' ? saved[key] : state[key]);
  // Earlier versions kept only the Mana Prism CEs that were turned off, under another name.
  const disabled = saved.disabledCes ?? saved.disabledMana;
  const next = {
    questId: isQuest(saved.questId) ? saved.questId : state.questId,
    freeBond: readNumber(saved.freeBond, 1, MAX_BOND, state.freeBond),
    costCap: readNumber(saved.costCap, 0, MAX_COST, state.costCap),
    slots: readSlots(saved.slots, data),
    supportFront: flag('supportFront'),
    supportGrand: flag('supportGrand'),
    pinned: null,
    disabledCes: Array.isArray(disabled) ? data.ces.map(c => c.no).filter(no => disabled.includes(no)).sort((a, b) => a - b) : [],
    allowCostume: flag('allowCostume'),
    lang: LANGS.includes(saved.lang) ? saved.lang : state.lang,
  };
  return { ...next, pinned: readPinned(next, saved.pinned, data) };
}
