const assert = require('node:assert/strict');
const test = require('node:test');
const { extensionModulePath, createExtensionAssetHints } = require('./extensionAssetHints');

const extension = (name, resourceVersion = '10') => ({
  link: `/dist/${name}/index.js`,
  resourceVersion,
});
const response = contentLength => ({
  status: 200,
  contentType: 'application/javascript; charset=utf-8',
  contentLength,
});
const path = extensionModulePath;

test('learns only installed current-version sizes and preloads only the largest qualifying script', () => {
  const hints = createExtensionAssetHints();
  const a = extension('small'),
    b = extension('large'),
    c = extension('larger');
  assert.equal(hints.select([a, b, c]), undefined);
  hints.observe(path(a), response(200000));
  hints.observe(path(b), response(900000));
  hints.observe(path(c), response(1500000));
  assert.equal(hints.select([a, b, c]), path(c));
  assert.equal(hints.select([a, b]), path(b));
  assert.equal(hints.select([a, extension('large', '11')]), undefined);
  assert.equal(hints.select([]), undefined);
});

test('observations cannot create a hint for an unregistered resource', () => {
  const hints = createExtensionAssetHints();
  const x = extension('unknown');
  hints.observe(path(x), response(900000));
  assert.equal(hints.select([x]), undefined);
});

test('invalid bundle paths and versions keep the original import behavior', () => {
  for (const x of [
    { link: '//remote.invalid/script.js', resourceVersion: '1' },
    { link: '/dist/../file.js', resourceVersion: '1' },
    { link: '/dist/./file.js', resourceVersion: '1' },
    { link: '/dist/file.js?extra=1', resourceVersion: '1' },
    { link: '/dist/file.js', resourceVersion: '1&extra=2' },
    { link: '/dist/file.css', resourceVersion: '1' },
    { link: '/dist/file.js', resourceVersion: undefined },
  ])
    assert.equal(path(x), undefined);
});

test('ignores non-public representation hints, partial, encoded and failed responses', () => {
  const x = extension('large');
  for (const override of [
    { status: 404 },
    { status: 206 },
    { range: 'bytes 0-2/100' },
    { contentType: 'text/html' },
    { encoding: 'gzip' },
    { cacheControl: 'private, max-age=60' },
    { cacheControl: 'no-store' },
    { vary: 'Cookie, Accept-Encoding' },
    { vary: '*' },
    { setCookie: 'fixture=1' },
    { contentLength: Infinity },
    { contentLength: -1 },
  ]) {
    const hints = createExtensionAssetHints();
    hints.select([x]);
    hints.observe(path(x), { ...response(900000), ...override });
    assert.equal(hints.select([x]), undefined);
  }
});

test('bounded metadata evicts old versions without affecting the installed plugin list', () => {
  const hints = createExtensionAssetHints({ limit: 2 });
  const a = extension('a'),
    b = extension('b'),
    c = extension('c');
  hints.select([a, b]);
  hints.observe(path(a), response(900000));
  hints.observe(path(b), response(900000));
  hints.select([c]);
  assert.equal(hints.select([a]), undefined);
});
