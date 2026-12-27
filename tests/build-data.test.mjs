import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sameContent } from '../scripts/lib/transform.mjs';
import { mini } from './helpers.mjs';

test('sameContent ignores only the date', () => {
  assert.equal(sameContent(mini, { ...mini, generatedAt: '2030-01-01T00:00:00.000Z' }), true);
  const changed = structuredClone(mini);
  changed.servants[0].forms[0].hits.pop();
  assert.equal(sameContent(mini, changed), false);
  assert.equal(sameContent(null, mini), false);
});

test('a failed download leaves the old data alone', async t => {
  const server = createServer((req, res) => res.writeHead(500).end());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const dir = await mkdtemp(join(tmpdir(), 'bond-data-'));
  t.after(async () => { server.close(); await rm(dir, { recursive: true }); });
  const out = join(dir, 'data.json');
  await writeFile(out, 'old');

  const child = spawn(process.execPath, [fileURLToPath(new URL('../scripts/build-data.mjs', import.meta.url))], {
    env: { ...process.env, ATLAS_BASE: `http://127.0.0.1:${server.address().port}`, OUT_FILE: out },
  });
  let errors = '';
  child.stderr.on('data', d => (errors += d));
  const [code] = await once(child, 'close');
  assert.equal(code, 1);
  assert.match(errors, /HTTP 500/);
  assert.equal(await readFile(out, 'utf8'), 'old');
  assert.deepEqual(await readdir(dir), ['data.json']);
});
