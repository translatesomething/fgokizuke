// Downloads the Atlas Academy JP exports and rewrites site/data/data.json when something changed.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform, checkRegression, sameContent } from './lib/transform.mjs';

const BASE = process.env.ATLAS_BASE || 'https://api.atlasacademy.io/export/JP';
const OUT = process.env.OUT_FILE || fileURLToPath(new URL('../site/data/data.json', import.meta.url));
const OVERRIDES = new URL('./overrides.json', import.meta.url);

async function download(name) {
  const res = await fetch(`${BASE}/${name}.json`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

async function readOld() {
  try {
    return JSON.parse(await readFile(OUT, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

try {
  const [servants, equips, servantsEn, equipsEn] = await Promise.all(
    ['nice_servant', 'nice_equip', 'basic_servant_lang_en', 'basic_equip_lang_en'].map(download));
  const overrides = JSON.parse(await readFile(OVERRIDES, 'utf8'));
  const { data, warnings } = transform({
    servants, equips, servantsEn, equipsEn, overrides, now: Math.floor(Date.now() / 1000),
  });
  const old = await readOld();
  const problems = checkRegression(old, data);
  if (problems.length) throw new Error(problems.join('; '));

  if (sameContent(old, data)) {
    console.log('No changes, file left as it is.');
  } else {
    await mkdir(dirname(OUT), { recursive: true });
    await writeFile(`${OUT}.tmp`, JSON.stringify(data));
    await rename(`${OUT}.tmp`, OUT);
  }

  console.log(`${data.servants.length} servants, ${data.ces.length} CEs`);
  for (const ce of data.ces.filter(c => !c.all)) {
    const count = data.servants.filter(s => s.forms.some(f => f.hits.includes(ce.no))).length;
    console.log(`${ce.no}:${count}  ${ce.label.en}`);
  }
  warnings.forEach(w => console.warn(`warning: ${w}`));
} catch (e) {
  console.error(`Data not updated: ${e.message}`);
  process.exitCode = 1;
}
