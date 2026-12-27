import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createServer } from '../scripts/serve.mjs';

const root = fileURLToPath(new URL('../site/', import.meta.url));

// http.request sends the path as written; fetch would tidy up the dots first.
const get = (port, path) => new Promise((resolve, reject) => {
  request({ port, path, host: '127.0.0.1' }, res => {
    let body = '';
    res.on('data', c => (body += c)).on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
  }).on('error', reject).end();
});

test('local server', async t => {
  const server = createServer(root);
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const { port } = server.address();

  const home = await get(port, '/?x=1');
  assert.deepEqual([home.status, home.type.split(';')[0]], [200, 'text/html']);
  assert.match(home.body, /app\.js/);
  assert.match((await get(port, '/js/engine.js')).type, /^text\/javascript/);
  assert.match((await get(port, '/data/data.json')).type, /^application\/json/);
  for (const path of ['/..%2fpackage.json', '/../package.json', '/..%5cpackage.json', '/nope.js', '/js', '/%']) {
    const res = await get(port, path);
    assert.ok([400, 403, 404].includes(res.status), `${path} → ${res.status}`);
    assert.doesNotMatch(res.body, /fgo-bond-ce/);
  }
});
