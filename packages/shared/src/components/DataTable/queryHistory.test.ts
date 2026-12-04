import assert from 'node:assert/strict';
import test from 'node:test';
import type { TableState } from 'react-table';
import { genQueryString } from './utils';

test('replacing list filters preserves the router entry and removes cleared search terms', () => {
  const state = { idx: 3, key: 'list', usr: { from: 'project' } };
  const location = new URL('https://ks.test/ws/clusters/host/projects/ns/pods?name=old#list');
  const calls: string[] = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location,
      history: {
        state,
        replaceState: (entry: unknown, _: string, target: URL) => {
          assert.equal(entry, state);
          calls.push('replace');
          location.href = target.href;
        },
        pushState: () => calls.push('push'),
      },
    },
  });
  try {
    const table = {
      pageIndex: 1,
      pageSize: 10,
      filters: [{ id: 'status', value: 'Running' }],
      sortBy: [{ id: 'startTime', desc: true }],
    } as TableState;
    genQueryString(table, true);
    assert.equal(location.pathname, '/ws/clusters/host/projects/ns/pods');
    assert.equal(location.searchParams.get('page'), '2');
    assert.equal(location.searchParams.get('status'), 'Running');
    assert.equal(location.searchParams.has('name'), false);
    assert.equal(location.hash, '#list');
    genQueryString(table, true);
    assert.deepEqual(calls, ['replace']);
    genQueryString(table);
    assert.deepEqual(calls, ['replace', 'push']);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
