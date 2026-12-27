// Bond calculations. Percentages are integers in thousandths (200 = 20%), so nothing here rounds
// until a number is shown.
import { groupOf } from './quests.js';

const weightOf = (front, supportFront) => 100 + (front ? 20 : 0) + (supportFront ? 4 : 0);

export function bondOf({ base, front, supportFront, pct, bonus, flat }) {
  const placed = Math.floor(base * weightOf(front, supportFront) / 100);
  return Math.floor(placed * (1000 + pct + bonus) / 1000) + flat;
}

const byNumber = (a, b) => a - b;

function compareLists(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

const applies = (ce, form) => ce.all || form.hits.includes(ce.no);

// Everything about the request that does not depend on which CEs are worn.
function prepare(input, data) {
  const servants = new Map(data.servants.map(s => [s.no, s]));
  const ces = new Map(data.ces.map(c => [c.no, c]));
  const members = input.team.map(m => {
    const servant = servants.get(m.no);
    const allowed = servant.forms.filter(f => input.allowCostume || f.kind !== 'costume');
    return { ...m, servant, forms: allowed, weight: weightOf(m.front, input.support.front) };
  });
  const servantCost = members.reduce((sum, m) => sum + m.servant.cost, 0);
  const grandSupport = input.grandQuest && input.support.grand;
  const grand = input.grandQuest ? members.find(m => m.grand) : null;
  return {
    input,
    ces,
    members,
    servantCost,
    budget: input.costCap - servantCost,
    freeSlots: grand ? 1 : 0,
    // Anyone borrowing the Grand brings servants it can be used with.
    borrowers: grand ? data.servants.filter(s => groupOf(s.classTrait) === groupOf(grand.servant.classTrait)) : [],
    supportSlots: grandSupport ? 2 : 1,
    bonus: 250 * members.filter(m => m.bond15).length,
    ownPool: input.enabledCes.filter(no => ces.has(no)).map(no => ces.get(no)),
    supportPool: data.ces.filter(c => c.group === 'mana'),
  };
}

const errorOf = ctx => {
  if (!ctx.members.length) return 'EMPTY';
  if (ctx.budget < 0) return 'SERVANT_COST';
  if (!ctx.members.some(m => m.receives)) return 'NO_RECEIVER';
  return null;
};

// Forms worth trying: a form that matches a subset of another form's CEs can never be better.
function usefulForms(forms) {
  const sets = forms.map(f => new Set(f.hits));
  return forms.filter((f, i) => !forms.some((g, j) => i !== j &&
    f.hits.every(h => sets[j].has(h)) && (g.hits.length > f.hits.length || j < i)));
}

function formAssignments(members) {
  return members.reduce((all, m) => {
    const forms = m.receives ? usefulForms(m.forms) : m.forms.slice(0, 1);
    return all.flatMap(prefix => forms.map(f => [...prefix, f]));
  }, [[]]);
}

// What one CE adds: a percentage per member followed by flat points per member.
function gainOf(ce, side, members, forms) {
  const on = members.map((m, i) => m.receives && applies(ce, forms[i]));
  return [...on.map(x => (x ? ce[side] : 0)), ...on.map(x => (x ? ce.flat : 0))];
}

// Every distinct total gain reachable with the given CEs, each with its cheapest set.
// CEs are taken from the most expensive down, so the first `free` picks are the ones worth
// putting in cost-free slots.
function reachable(items, width, { slots, free, budget }) {
  const groups = new Map();
  for (const item of items) {
    if (!item.gain.some(g => g > 0)) continue;
    const key = `${item.cost}|${item.gain}`;
    if (!groups.has(key)) groups.set(key, { cost: item.cost, gain: item.gain, nos: [] });
    groups.get(key).nos.push(item.no);
  }
  const ordered = [...groups.values()].sort((a, b) => b.cost - a.cost);
  ordered.forEach(g => g.nos.sort(byNumber));

  let states = new Map([['', { gain: Array(width).fill(0), cost: 0, nos: [] }]]);
  const better = (a, b) => !b || a.cost - b.cost < 0 || (a.cost === b.cost && compareLists(a.nos, b.nos) < 0);
  for (const group of ordered) {
    const next = new Map(states);
    for (const state of states.values()) {
      let { gain, cost } = state;
      for (let take = 1; take <= group.nos.length && state.nos.length + take <= slots; take++) {
        if (state.nos.length + take > free) cost += group.cost;
        if (cost > budget) break;
        gain = gain.map((g, i) => g + group.gain[i]);
        const nos = [...state.nos, ...group.nos.slice(0, take)].sort(byNumber);
        const candidate = { gain, cost, nos };
        const key = `${gain}|${nos.length}|${cost}`;
        if (better(candidate, next.get(key))) next.set(key, candidate);
      }
    }
    states = next;
  }

  const cheapest = new Map();
  for (const state of states.values()) {
    const key = String(state.gain);
    if (better(state, cheapest.get(key))) cheapest.set(key, state);
  }
  return undominated([...cheapest.values()]);
}

// Drops a set when another gives every member at least as much for no more cost. All the ways
// options are scored only ever improve with more gain, so a dropped set could not have won.
function undominated(states) {
  const sum = s => s.gain.reduce((a, g) => a + g, 0);
  const sorted = states.map(s => ({ s, sum: sum(s) })).sort((a, b) => b.sum - a.sum).map(x => x.s);
  const kept = [];
  for (const state of sorted) {
    if (!kept.some(k => k.cost <= state.cost && k.gain.every((g, i) => g >= state.gain[i]))) kept.push(state);
  }
  return kept;
}

// Unrounded bond of the chosen members, scaled by 100000 to stay an integer.
function rawBond(ctx, gain, include) {
  const n = ctx.members.length;
  return ctx.members.reduce((sum, m, i) => m.receives && include(m)
    ? sum + ctx.input.base * m.weight * (1000 + gain[i] + ctx.bonus) + gain[n + i] * 100000
    : sum, 0);
}

const starred = m => m.star && m.receives;
const everyone = () => true;

const SCORES = {
  total: (ctx, gain) => [rawBond(ctx, gain, everyone)],
  starMax: (ctx, gain) => [rawBond(ctx, gain, starred), rawBond(ctx, gain, everyone)],
  even: (ctx, gain) => [
    Math.min(...gain.filter((_, i) => ctx.members[i]?.receives)),
    rawBond(ctx, gain, everyone),
  ],
};

function ownOutcomes(ctx, forms) {
  const items = ctx.ownPool.map(ce => ({ no: ce.no, cost: ce.cost, gain: gainOf(ce, 'own', ctx.members, forms) }));
  return reachable(items, ctx.members.length * 2, { slots: ctx.members.length + ctx.freeSlots, free: ctx.freeSlots, budget: ctx.budget });
}

function supportOutcomes(ctx, forms) {
  const { pinned } = ctx.input.support;
  const pool = pinned ? pinned.filter(no => ctx.ces.has(no)).map(no => ctx.ces.get(no)) : ctx.supportPool;
  const items = pool.map(ce => ({ no: ce.no, cost: 0, gain: gainOf(ce, 'sup', ctx.members, forms) }));
  if (pinned) {
    const gain = items.reduce((sum, it) => sum.map((g, i) => g + it.gain[i]), Array(ctx.members.length * 2).fill(0));
    return [{ gain, cost: 0, nos: items.map(it => it.no).sort(byNumber) }];
  }
  return reachable(items, ctx.members.length * 2, { slots: ctx.supportSlots, free: ctx.supportSlots, budget: 0 });
}

const addGains = (a, b) => a.map((x, i) => x + b[i]);

function isBetter(a, b) {
  if (!b) return true;
  const byScore = compareLists(a.score, b.score);
  if (byScore) return byScore > 0;
  if (a.cost !== b.cost) return a.cost < b.cost;
  return (compareLists(a.own, b.own) || compareLists(a.support, b.support)) < 0;
}

function search(ctx, objectives) {
  const best = {};
  for (const forms of formAssignments(ctx.members)) {
    const supports = supportOutcomes(ctx, forms);
    for (const own of ownOutcomes(ctx, forms)) {
      for (const support of supports) {
        const gain = addGains(support.gain, own.gain);
        for (const id of objectives) {
          const candidate = { score: SCORES[id](ctx, gain), cost: own.cost, own: own.nos, support: support.nos };
          if (isBetter(candidate, best[id])) best[id] = candidate;
        }
      }
    }
  }
  return best;
}

function rowFor(ctx, member, own, support) {
  const parts = form => [
    ...own.filter(ce => applies(ce, form)).map(ce => ({ ce: ce.no, pct: ce.own, flat: ce.flat, from: 'own' })),
    ...support.filter(ce => applies(ce, form)).map(ce => ({ ce: ce.no, pct: ce.sup, flat: ce.flat, from: 'support' })),
  ];
  const sum = (list, key) => list.reduce((total, p) => total + p[key], 0);
  const value = f => ctx.input.base * member.weight * sum(f.parts, 'pct') + sum(f.parts, 'flat') * 100000;
  const tried = member.forms.map(form => ({ form, parts: parts(form) }));
  const top = Math.max(...tried.map(value));
  const winners = tried.filter(f => value(f) === top);
  const chosen = winners.find(f => f.form.kind !== 'costume') ?? winners[0];
  const matters = winners.length < tried.length;
  const costumeOnly = matters && chosen.form.kind === 'costume';
  const stages = winners.filter(f => f.form.kind !== 'costume').flatMap(f => f.form.stages).sort(byNumber);
  const pct = sum(chosen.parts, 'pct');
  return {
    no: member.no,
    pct,
    bond: member.receives ? bondOf({
      base: ctx.input.base, front: member.front, supportFront: ctx.input.support.front,
      pct, bonus: ctx.bonus, flat: sum(chosen.parts, 'flat'),
    }) : 0,
    stages: matters && !costumeOnly ? stages : null,
    costumeOnly,
    parts: chosen.parts.map(({ flat, ...p }) => (flat ? { ...p, flat } : p)),
  };
}

function rowsFor(ctx, ownNos, supportNos) {
  const get = no => ctx.ces.get(no);
  return ctx.members.map(m => rowFor(ctx, m, ownNos.map(get), supportNos.map(get)));
}

const totalOf = rows => rows.reduce((sum, r) => sum + r.bond, 0);

// How much a CE on the Grand is worth to a player who borrows it: halfway between a team picked
// without looking (only the share of the class it works for counts) and one that fits it fully.
function shareValue(ctx, ce) {
  const helped = ctx.borrowers.filter(s => s.forms.some(f => applies(ce, f))).length;
  return (ce.sup + ce.flat * 1000 / ctx.input.base) * (1 + helped / ctx.borrowers.length) / 2;
}

// Who wears which CE makes no difference to the team, so the Grand gets the two that help borrowers
// most. The free slot still has to take one of the costliest CEs, or the rest would cost more.
function placeOwn(ctx, own) {
  if (!ctx.freeSlots) return { paid: [...own].sort(byNumber), free: [], onGrand: null };
  const cost = no => ctx.ces.get(no).cost;
  const value = new Map(own.map(no => [no, shareValue(ctx, ctx.ces.get(no))]));
  const best = list => [...list].sort((a, b) => value.get(b) - value.get(a) || a - b)[0] ?? null;
  const free = best(own.filter(no => cost(no) === Math.max(...own.map(cost))));
  const paid = own.filter(no => no !== free).sort(byNumber);
  return { paid, free: free === null ? [] : [free], onGrand: best(paid) };
}

function toOption(ctx, id, found) {
  const rows = rowsFor(ctx, found.own, found.support);
  return {
    ids: [id],
    own: placeOwn(ctx, found.own),
    support: found.support,
    cost: ctx.servantCost + found.cost,
    total: totalOf(rows),
    rows,
  };
}

// Unrounded bond of a row, on the same scale as rawBond.
const rawOfRow = (ctx, member, row) => (member.receives
  ? ctx.input.base * member.weight * (1000 + row.pct + ctx.bonus) + row.parts.reduce((sum, p) => sum + (p.flat ?? 0), 0) * 100000
  : 0);

// Every support worth listing, given the CEs the team already wears. Supports that give every
// servant the same percentages are the same advice, so only the first of them is kept.
// Ranking uses the unrounded `raw` values: rounding could put a worse support on top.
function supportRows(ctx, own, slots) {
  const useful = ctx.supportPool
    .filter(ce => ctx.members.some(m => m.receives && m.forms.some(f => applies(ce, f))))
    .map(ce => ce.no).sort(byNumber);
  const choices = slots === 2 && useful.length > 1
    ? useful.flatMap((a, i) => useful.slice(i + 1).map(b => [a, b]))
    : useful.map(a => [a]);
  const distinct = new Map();
  for (const support of choices) {
    const rows = rowsFor(ctx, own, support);
    const key = String(rows.map(r => r.pct));
    if (!distinct.has(key)) {
      distinct.set(key, { support, rows, raw: rows.map((r, i) => rawOfRow(ctx, ctx.members[i], r)) });
    }
  }
  return [...distinct.values()];
}

const sumOf = list => list.reduce((a, b) => a + b, 0);

function rankFor(rows, target) {
  const pctOf = row => (target === null ? null : row.rows.find(r => r.no === target).pct);
  return [...rows]
    .sort((a, b) => pctOf(b) - pctOf(a) || sumOf(b.raw) - sumOf(a.raw) || compareLists(a.support, b.support))
    .map(row => ({ support: row.support, targetPct: pctOf(row), total: totalOf(row.rows), rows: row.rows }));
}

export function supportTable(input, data, own, target, size = 5) {
  const ctx = prepare(input, data);
  const pairs = rankFor(supportRows(ctx, own, ctx.supportSlots), target).slice(0, size);
  const single = ctx.supportSlots === 2 ? rankFor(supportRows(ctx, own, 1), target)[0] ?? null : null;
  return { pairs, single };
}

export function bestSupportPerServant(input, data, own) {
  const ctx = prepare(input, data);
  const rows = supportRows(ctx, own, ctx.supportSlots);
  return ctx.members.filter(m => m.receives).map(m => ({ no: m.no, row: rankFor(rows, m.no)[0] }));
}

// The best option's own CEs, with the support chosen for the starred servants instead.
function starSupport(ctx, total) {
  const starBond = row => sumOf(row.raw.filter((_, i) => starred(ctx.members[i])));
  const [top] = supportRows(ctx, total.own, ctx.supportSlots)
    .sort((a, b) => starBond(b) - starBond(a) || sumOf(b.raw) - sumOf(a.raw) || compareLists(a.support, b.support));
  return { ...total, support: ctx.input.support.pinned || !top ? total.support : top.support };
}

const sameResult = (a, b) => a.cost === b.cost && a.rows.every((r, i) => r.pct === b.rows[i].pct && r.bond === b.rows[i].bond);

export function solve(input, data) {
  const ctx = prepare(input, data);
  const error = errorOf(ctx);
  if (error) return { error, servantCost: ctx.servantCost, options: [] };

  const hasStar = ctx.members.some(starred);
  const found = search(ctx, hasStar ? ['total', 'starMax', 'even'] : ['total', 'even']);
  if (hasStar) found.starSupport = starSupport(ctx, found.total);

  const options = [];
  for (const id of ['total', 'starSupport', 'starMax', 'even']) {
    if (!found[id]) continue;
    const option = toOption(ctx, id, found[id]);
    const same = options.find(o => sameResult(o, option));
    if (same) same.ids.push(id);
    else options.push(option);
  }
  return { error: null, servantCost: ctx.servantCost, options };
}
