// Turns raw Atlas Academy exports into the small data file the page loads.

const BOND = 'servantFriendshipUp';
const CLASS_TRAITS = new Set([100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 115, 117, 120, 124, 129, 132]);
const ATTRIBUTE_TRAITS = { sky: 200, earth: 201, human: 202, star: 203, beast: 204 };
const STAGE_OF_KEY = { 0: 1, 1: 2, 2: 2, 3: 3, 4: 3 };
const GROUPS = { svtEquipManaExchange: 'mana', svtEquipCampaign: 'campaign' };

const TRAIT_LABELS = {
  2: ['Female', '女性'],
  100: ['Saber', 'セイバー'],
  101: ['Lancer', 'ランサー'],
  102: ['Archer', 'アーチャー'],
  103: ['Rider', 'ライダー'],
  104: ['Caster', 'キャスター'],
  105: ['Assassin', 'アサシン'],
  106: ['Berserker', 'バーサーカー'],
  203: ['Star', '星'],
  300: ['Lawful', '秩序'],
  301: ['Chaotic', '混沌'],
  302: ['Neutral', '中立'],
  303: ['Good', '善'],
  304: ['Evil', '悪'],
  2654: ['Living Human', '今を生きる人類'],
  2780: ['Has Costume', '霊衣を持つ者'],
  2821: ['Animal Characteristics', 'ケモノ科'],
  2858: ['7 Knight Classes', '七騎士'],
  2883: ['Fate/stay night', 'Fate/stay night'],
};

const byNo = (a, b) => a.no - b.no;
const nameMap = list => new Map(list.map(x => [x.collectionNo, x.name]));

function bondSkill(equip) {
  return equip.skills
    .filter(s => s.functions.some(f => f.funcType === BOND))
    .sort((a, b) => b.condLimitCount - a.condLimitCount)[0];
}

function ceCondition(fn) {
  // An array of clauses: OR between clauses, AND inside one. Empty means everyone.
  if (fn.overWriteTvalsList?.length) return fn.overWriteTvalsList;
  return fn.functvals.map(t => [t]);
}

function label(ce, clauses, warnings) {
  const word = (trait, lang) => {
    const known = TRAIT_LABELS[trait.id];
    if (known) return known[lang];
    if (lang === 0) warnings.push(`CE ${ce.no}: no label for trait ${trait.id} (${trait.name})`);
    return trait.name;
  };
  // Single-servant ids (Atlas calls them "unknown") still match but say nothing to a reader.
  const named = clauses.filter(c => !c.every(t => t.name === 'unknown' && !TRAIT_LABELS[t.id]));
  const shown = named.length ? named : clauses;
  const text = (lang, all, or) =>
    shown.length ? shown.map(c => c.map(t => word(t, lang)).join(' + ')).join(or) : all;
  const bonus = (flatUnit) => ce.flat ? `+${ce.flat}${flatUnit}` : `+${ce.own / 10}%`;
  const differs = ce.own !== ce.sup;
  return {
    en: `${bonus(' pts')} · ${text(0, 'All', ' or ')}${differs ? ` (support: +${ce.sup / 10}%)` : ''}`,
    ja: `${bonus('pt')} · ${text(1, '全員', ' または ')}${differs ? ` (サポート時 +${ce.sup / 10}%)` : ''}`,
  };
}

function transformCe(equip, nameEn, warnings) {
  const no = equip.collectionNo;
  const fns = bondSkill(equip).functions.filter(f => f.funcType === BOND);
  const fn = fns[0];
  const own = fn.svals.at(-1);
  const sup = { ...own, ...fn.followerVals?.at(-1) };
  if (fns.length !== 1) throw new Error(`CE ${no}: expected one bond effect, found ${fns.length}`);
  if (fn.funcquestTvals?.length || own.Individuality) throw new Error(`CE ${no}: unsupported bond condition`);
  if (!own.RateCount && !own.AddCount) throw new Error(`CE ${no}: unknown bond value`);
  const group = GROUPS[equip.flag];
  if (!group) warnings.push(`CE ${no}: unexpected flag ${equip.flag}, treated as campaign`);
  const clauses = ceCondition(fn);
  const ce = {
    no,
    name: equip.name,
    nameEn: nameEn ?? equip.name,
    face: Object.values(equip.extraAssets?.faces?.equip ?? {})[0] ?? null,
    cost: equip.cost,
    group: group ?? 'campaign',
    all: clauses.length === 0,
    own: own.RateCount ?? 0,
    sup: sup.RateCount ?? 0,
    flat: own.AddCount ?? 0,
  };
  ce.label = label(ce, clauses, warnings);
  return { ce, clauses };
}

const isPermanentBondCe = equip => {
  const skill = bondSkill(equip);
  return equip.collectionNo > 0 && skill &&
    !skill.functions.some(f => f.funcType === BOND && f.svals.some(v => v.EventId));
};

function formsOf(servant, conditional, overrides, now) {
  const raw = [];
  for (const kind of ['ascension', 'costume']) {
    for (const [key, traits] of Object.entries(servant.ascensionAdd?.individuality?.[kind] ?? {})) {
      if (!traits.length || (kind === 'ascension' && !(key in STAGE_OF_KEY))) continue;
      raw.push({ kind, key, traits });
    }
  }
  if (!raw.some(f => f.kind === 'ascension')) raw.unshift({ kind: 'base', key: '0', traits: servant.traits });

  const extra = (servant.traitAdd ?? []).filter(t =>
    !t.eventId && t.condType === 'none' && t.startedAt <= now && now < t.endedAt);
  const forms = [];
  for (const { kind, key, traits } of raw) {
    const ids = new Set(traits.map(t => t.id));
    // Atlas keeps a form's attribute apart from its trait list, which still shows the base one.
    const attribute = servant.ascensionAdd?.attribute?.[kind]?.[key];
    if (attribute) {
      if (!(attribute in ATTRIBUTE_TRAITS)) throw new Error(`Servant ${servant.collectionNo}: unknown attribute ${attribute}`);
      Object.values(ATTRIBUTE_TRAITS).forEach(id => ids.delete(id));
      ids.add(ATTRIBUTE_TRAITS[attribute]);
    }
    for (const t of extra) {
      if (t.limitCount === -1 || t.limitCount === Number(key)) t.trait.forEach(x => ids.add(x.id));
    }
    for (const o of [overrides?.['*'], overrides?.[kind + key]]) {
      o?.add?.forEach(id => ids.add(id));
      o?.remove?.forEach(id => ids.delete(id));
    }
    const hits = conditional
      .filter(({ clauses }) => clauses.some(c => c.every(t => ids.has(t.id))))
      .map(({ ce }) => ce.no);
    const stage = kind === 'ascension' ? STAGE_OF_KEY[key] : null;
    const same = forms.find(f => f.kind === kind && f.hits.join() === hits.join());
    if (!same) forms.push({ kind, stages: stage ? [stage] : [], hits });
    else if (stage && !same.stages.includes(stage)) same.stages.push(stage);
  }
  return forms;
}

export function transform({ servants, equips, servantsEn, equipsEn, overrides, now }) {
  const warnings = [];
  const equipNames = nameMap(equipsEn);
  const servantNames = nameMap(servantsEn);
  const parsed = equips.filter(isPermanentBondCe)
    .map(e => transformCe(e, equipNames.get(e.collectionNo), warnings))
    .sort((a, b) => byNo(a.ce, b.ce));
  const conditional = parsed.filter(p => !p.ce.all);

  const out = servants
    .filter(s => (s.type === 'normal' || s.type === 'heroine') && s.collectionNo > 0)
    .map(s => {
      const classTrait = s.traits.find(t => CLASS_TRAITS.has(t.id))?.id ?? null;
      if (classTrait === null) warnings.push(`Servant ${s.collectionNo}: unknown class ${s.className}`);
      return {
        no: s.collectionNo,
        name: s.name,
        nameEn: servantNames.get(s.collectionNo) ?? s.name,
        cls: s.className,
        classTrait,
        rarity: s.rarity,
        cost: s.cost,
        face: s.extraAssets?.faces?.ascension?.['1'] ?? null,
        forms: formsOf(s, conditional, overrides[s.collectionNo], now),
      };
    })
    .sort(byNo);

  return {
    data: { generatedAt: new Date(now * 1000).toISOString(), servants: out, ces: parsed.map(p => p.ce) },
    warnings,
  };
}

export function checkRegression(oldData, newData) {
  if (!oldData) return [];
  return [['servants', 'servants'], ['ces', 'CEs']]
    .filter(([key]) => newData[key].length < oldData[key].length)
    .map(([key, word]) => `${word} dropped from ${oldData[key].length} to ${newData[key].length}`);
}

export function sameContent(a, b) {
  const text = data => JSON.stringify({ ...data, generatedAt: null });
  return text(a) === text(b);
}
