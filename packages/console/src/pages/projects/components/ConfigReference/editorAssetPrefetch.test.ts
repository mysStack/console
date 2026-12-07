import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorAssetPrefetch, getEditorAssetPaths } from './editorAssetPrefetch';

const manifest = {
  'vendor.js': '0.a20e24279093ac61aa83.js',
  'common.js': '1.c6af097e6e25463fc133.js',
  'common.css': '1.c6af097e6e25463fc133.css',
  'actions.js': '3.2eda1eadd9dbfbaecc3f.js',
  'actions.css': '3.2eda1eadd9dbfbaecc3f.css',
  'main.js': 'main.0c085eab5778d0dc5106.js',
};

test('selects only the five measured late editor assets', () => {
  assert.equal(getEditorAssetPaths(manifest).length, 5);
  assert.ok(getEditorAssetPaths(manifest).every(path => path.startsWith('/dist/v3dist/')));
  assert.deepEqual(getEditorAssetPaths({ 'vendor.js': 'vendor.js' }), []);
  assert.deepEqual(getEditorAssetPaths({ 'vendor.js': 'x.12345678.css' }), []);
});

test('starts only on demand and shares the same completed prefetch', async () => {
  const calls: string[] = [];
  const fetcher = async (input: string) => {
    calls.push(input);
    return {
      ok: true,
      json: async () => manifest,
      arrayBuffer: async () => new ArrayBuffer(0),
    };
  };
  const prefetch = createEditorAssetPrefetch(fetcher as typeof fetch);
  assert.equal(calls.length, 0);
  const a = prefetch();
  const b = prefetch();
  assert.equal(a, b);
  assert.equal(await a, true);
  assert.equal(await prefetch(), true);
  assert.equal(calls.length, 6);
});

test('can retry after a transient static resource failure', async () => {
  let calls = 0;
  const fetcher = async () => {
    calls++;
    if (calls === 1) throw Error('unavailable');
    return {
      ok: true,
      json: async () => manifest,
      arrayBuffer: async () => new ArrayBuffer(0),
    };
  };
  const prefetch = createEditorAssetPrefetch(fetcher as typeof fetch);
  assert.equal(await prefetch(), false);
  assert.equal(await prefetch(), true);
  assert.equal(calls, 7);
});
