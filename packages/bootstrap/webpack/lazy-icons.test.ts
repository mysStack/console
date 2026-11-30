/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import lazyIconsLoader from './lazy-icons-loader';
import systemImportsLoader from './systemjs-imports-loader';

const iconsPath = require.resolve('@kubed/icons');
const source = readFileSync(iconsPath, 'utf8');
const iconRequire = createRequire(iconsPath);

function evaluateBarrel(code: string) {
  const exports = {};
  const calls: string[] = [];
  runInNewContext(code, {
    exports,
    require: (name: string) => {
      calls.push(name);
      return iconRequire(name);
    },
  });
  return { exports, calls };
}

test('defers generated icon imports and preserves the full original component exports', () => {
  const changed = lazyIconsLoader(source);
  assert.notEqual(changed, source);
  const lazy = evaluateBarrel(changed);
  const original = evaluateBarrel(source);
  const keys = Object.keys(original.exports);
  assert.ok(keys.length > 1000);
  assert.deepEqual(Object.keys(lazy.exports), keys);
  assert.equal(lazy.calls.length, 0);
  for (const name of ['Add', keys[0], keys[Math.floor(keys.length / 2)], keys[keys.length - 1]]) {
    assert.ok(keys.includes(name), name);
    assert.equal(lazy.exports[name], original.exports[name]);
    assert.equal(lazy.exports[name], original.exports[name]);
  }
  assert.equal(lazy.calls.length, 4);
  for (const name of keys) {
    assert.equal(lazy.exports[name], original.exports[name], name);
  }
  assert.equal(lazy.calls.length, original.calls.length);
});

test('an unrecognized barrel retains its original behavior', () => {
  const unknown = 'var _x = require("./x"); exports.X = _x;';
  assert.equal(lazyIconsLoader(unknown), unknown);
});

test('SystemJS receives a complete namespace without evaluating unused icon getters', async () => {
  const lazy = evaluateBarrel(lazyIconsLoader(source));
  let compiled = '';
  systemImportsLoader.call(
    {
      query: { importsMap: { '@kubed/icons': 'core:@kubed/icons' } },
      async: () => (error: Error | null, content: string) => {
        assert.ifError(error);
        compiled = content;
      },
    },
    '',
  );

  const { System } = require('systemjs');
  const runtime = new System.constructor();
  runInNewContext(compiled, {
    System: runtime,
    require: (name: string) => {
      assert.equal(name, '@kubed/icons');
      return lazy.exports;
    },
  });
  const namespace = await runtime.import('core:@kubed/icons');
  assert.equal(Object.getPrototypeOf(namespace), null);
  assert.equal(namespace[Symbol.toStringTag], 'Module');
  assert.deepEqual(Object.keys(namespace), Object.keys(lazy.exports));
  assert.equal(lazy.calls.length, 0);
  assert.equal(namespace.Add, iconRequire('./add').default);
  assert.equal(lazy.calls.length, 1);
});
