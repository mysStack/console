import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultRegistry, defaultRegistryKey } from './createDefaultRegistry';
const object = (uid: string, creationTimestamp: string, enabled: boolean) => ({
  name: uid,
  uid,
  creationTimestamp,
  resourceVersion: '1',
  annotations: { [defaultRegistryKey]: String(enabled) },
});
test('switch only after creating the new Secret, retain previous default if demotion denied', async () => {
  for (const deny of [false, true]) {
    const old = object('old', '2026-01-01', true);
    const fresh = object('new', '2026-01-02', false);
    const selected = await createDefaultRegistry({
      create: async () => fresh,
      list: async () => [old, fresh],
      mark: async (item, enabled) => {
        if (deny && item.uid === old.uid) throw Error('conflict');
        item.annotations![defaultRegistryKey] = String(enabled);
        return item;
      },
    });
    assert.equal(selected, !deny);
    assert.equal(old.annotations[defaultRegistryKey], String(deny));
    assert.equal(fresh.annotations[defaultRegistryKey], String(!deny));
  }
});
test('failed creation cannot change the current default', async () => {
  await assert.rejects(
    createDefaultRegistry({
      create: async () => {
        throw Error('duplicate');
      },
      mark: async () => assert.fail(),
      list: async () => assert.fail(),
    }),
    /duplicate/,
  );
});
