import assert from 'node:assert/strict';
import test from 'node:test';
import { configDataPatch } from './configDataPatch';

test('project configuration edit patches changed keys with the version that opened the form', () => {
  const opened = {
    uid: 'fixture',
    resourceVersion: '21',
    _originData: {
      data: { 'old.key': 'old', keep: 'unchanged', empty: 'nonempty' },
    },
  };
  assert.deepEqual(
    configDataPatch(opened, { data: { keep: 'unchanged', empty: '', added: 'new' } }),
    {
      metadata: { uid: 'fixture', resourceVersion: '21' },
      data: { 'old.key': null, empty: '', added: 'new' },
    },
  );
});
