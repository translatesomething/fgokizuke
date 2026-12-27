import { readFileSync } from 'node:fs';

export const mini = JSON.parse(readFileSync(new URL('./fixtures/mini.json', import.meta.url), 'utf8'));
export const MANA = mini.ces.map(c => c.no);

const member = (no, front, o = {}) =>
  ({ no, front, grand: false, receives: true, bond15: false, star: false, ...o });

// `members` patches single servants by number; `support` is merged; the rest replaces.
function build(base, { members = {}, support = {}, ...rest }) {
  return {
    ...base,
    ...rest,
    support: { ...base.support, ...support },
    team: (rest.team ?? base.team).map(m => ({ ...m, ...members[m.no] })),
  };
}

export const riderTeam = (o = {}) => build({
  base: 4748, costCap: 118, grandQuest: true, enabledCes: MANA, allowCostume: true,
  team: [member(30, true, { grand: true }), member(108, true), member(24, false), member(23, false), member(27, false)],
  support: { front: true, grand: true, pinned: null },
}, o);

export const mixedTeam = (o = {}) => build({
  base: 3797, costCap: 118, grandQuest: false, enabledCes: MANA, allowCostume: true,
  team: [member(2, true), member(216, true), member(385, false), member(30, false), member(24, false)],
  support: { front: true, grand: false, pinned: null },
}, o);

export { member };
export const ownOf = option => [...option.own.paid, ...option.own.free].sort((a, b) => a - b);
export const pcts = option => option.rows.map(r => r.pct);
