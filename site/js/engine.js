// Bond calculations. Percentages are integers in thousandths (200 = 20%), so nothing here rounds
// until a number is shown.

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
  return {
    input,
    ces,
    members,
    servantCost,
    budget: input.costCap - servantCost,
    freeSlots: input.grandQuest && members.some(m => m.grand) ? 1 : 0,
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
  return [...cheapest.values()];
}

// Unrounded bond of the chosen members, scaled by 100000 to stay an integer.
function rawBond(ctx, gain, include) {
  const n = ctx.members.length;
  return ctx.members.reduce((sum, m, i) => m.receives && include(m)
    ? sum + ctx.input.base * m.weight * (1000 + gain[i] + ctx.bonus) + gain[n + i] * 100000
    : sum, 0);
}

const SCORES = {
  total: (ctx, gain) => [rawBond(ctx, gain, () => true)],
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

function toOption(ctx, id, found) {
  const byCost = [...found.own].sort((a, b) => ctx.ces.get(b).cost - ctx.ces.get(a).cost || a - b);
  const rows = rowsFor(ctx, found.own, found.support);
  return {
    ids: [id],
    own: { paid: byCost.slice(ctx.freeSlots).sort(byNumber), free: byCost.slice(0, ctx.freeSlots) },
    support: found.support,
    cost: ctx.servantCost + found.cost,
    total: totalOf(rows),
    rows,
  };
}

export function solve(input, data) {
  const ctx = prepare(input, data);
  const error = errorOf(ctx);
  if (error) return { error, servantCost: ctx.servantCost, options: [] };
  const best = search(ctx, ['total']);
  return { error: null, servantCost: ctx.servantCost, options: [toOption(ctx, 'total', best.total)] };
}
