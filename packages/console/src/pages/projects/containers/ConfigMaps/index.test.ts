import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(__filename.replace(/[^/]+$/, 'index.tsx'), 'utf8');

test('ConfigMap list uses the native ListPage and shared store', () => {
  assert.match(source, /ListPage/);
  assert.match(source, /configMapStore/);
  assert.match(source, /action: 'configmap\.create'/);
  assert.match(source, /v3Module: 'configmap'/);
  assert.match(source, /namespace,\s*workspace,\s*success: callback/);
  assert.doesNotMatch(source, /ConsoleV3ResourceList|wujieUrlPrefix|WujieReact|wujie-react/);
});
