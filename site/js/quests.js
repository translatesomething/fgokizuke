export const KENSAN = [3164, 3385, 3622, 3876, 4147, 4438, 4748]
  .map((bond, i) => ({ id: `k${i + 1}`, name: `冠位研鑽戦 ${'ⅠⅡⅢⅣⅤⅥⅦ'[i]}`, bond }));

export const FREE = { id: 'free', name: 'Free quest', bond: 3797 };

const GROUPS = new Map([
  ...['100', '101', '102', '103', '104', '105', '106'].map(c => [c, c]),
  ...['107', '108', '110', '115'].map(c => [c, 'extra1']),
  ...['109', '117', '120', '124', '129', '132'].map(c => [c, 'extra2']),
]);

// Servants that may enter the same 冠位研鑽戦 share a group.
export const groupOf = classTrait => GROUPS.get(String(classTrait)) ?? null;
