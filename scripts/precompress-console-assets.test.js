const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');
const { test } = require('node:test');
const Koa = require('koa');
const mount = require('koa-mount');
const serve = require('koa-static');
const compress = require('koa-compress');
const { precompressConsoleAssets } = require('./precompress-console-assets');

const content = Buffer.from('const example = "a generated console module";\n'.repeat(300));

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'console-precompress-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name, value = content) => {
    const target = path.join(root, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, value);
    return target;
  };
  return { root, write };
}

test('only precompresses generated, hashed V4 assets without replacing originals', t => {
  const { root, write } = fixture(t);
  const selected = [
    'dll/common.6dea8285.dll.js',
    'js/main.71ad6c5c.js',
    'js/chunks/detail.0123456789ab.js',
    'css/main.12345678.css',
    'locales/zh.f7238423.json',
    'entry/auth.0123456789ab.js',
  ].map(name => write(name));
  const skipped = [
    'server.js',
    'manifest.json',
    'dll/common-manifest.json',
    'js/unhashed.js',
    'dll/tiny.01234567.dll.js',
    'v3dist/js/main.01234567.js',
    'assets/vendor.01234567.js',
  ].map(name => write(name, name.includes('tiny') ? 'small' : content));
  const stats = precompressConsoleAssets(root);
  assert.equal(stats.length, selected.length);
  for (const file of selected) {
    assert.deepEqual(fs.readFileSync(file), content);
    assert.deepEqual(zlib.gunzipSync(fs.readFileSync(file + '.gz')), content);
    assert.deepEqual(zlib.brotliDecompressSync(fs.readFileSync(file + '.br')), content);
    assert.ok(fs.statSync(file + '.gz').size < content.length);
  }
  for (const file of skipped) {
    assert.ok(!fs.existsSync(file + '.gz'));
    assert.ok(!fs.existsSync(file + '.br'));
  }
});

function request(port, pathname, encoding, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: pathname,
        method,
        headers: { 'Accept-Encoding': encoding },
      },
      res => {
        const data = [];
        res.on('data', chunk => data.push(chunk));
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(data) }),
        );
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.end();
  });
}

test('existing Koa static pipeline negotiates sidecars, preserves MIME and Vary, and falls back', async t => {
  const { root, write } = fixture(t);
  const name = 'js/main.12345678.js';
  write(name);
  write('js/unhashed.js');
  precompressConsoleAssets(root);

  const app = new Koa();
  app.use(compress({ threshold: 2048 }));
  app.use(mount('/dist', serve(root, { index: false, maxage: 604800000 })));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;
  const url = '/dist/' + name;

  for (const [encoding, decode] of [
    ['gzip', zlib.gunzipSync],
    ['br', zlib.brotliDecompressSync],
  ]) {
    const response = await request(port, url, encoding);
    assert.equal(response.status, 200);
    assert.equal(response.headers['content-encoding'], encoding);
    assert.equal(Number(response.headers['content-length']), response.body.length);
    assert.match(response.headers['content-type'], /javascript/);
    assert.match(response.headers.vary, /Accept-Encoding/i);
    assert.match(response.headers['cache-control'], /max-age=604800/);
    assert.deepEqual(decode(response.body), content);
  }
  const identity = await request(port, url, 'identity');
  assert.equal(identity.status, 200);
  assert.equal(identity.headers['content-encoding'], undefined);
  assert.deepEqual(identity.body, content);
  const gzipOnly = await request(port, url, 'br;q=0, gzip');
  assert.equal(gzipOnly.headers['content-encoding'], 'gzip');
  assert.deepEqual(zlib.gunzipSync(gzipOnly.body), content);
  const head = await request(port, url, 'gzip', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.headers['content-encoding'], 'gzip');
  assert.equal(head.body.length, 0);
  const fallback = await request(port, '/dist/js/unhashed.js', 'gzip');
  assert.equal(fallback.status, 200);
  assert.deepEqual(zlib.gunzipSync(fallback.body), content);
  assert.equal((await request(port, '/dist/js/missing.12345678.js', 'gzip')).status, 404);
});
