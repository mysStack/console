import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultRegistry,
  defaultRegistryKey,
  selectDefaultRegistry,
} from './createDefaultRegistry';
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

test('select an existing older registry and preserve unrelated annotations', async () => {
  const older = object('selected', '2025', false);
  const current = object('current', '2026', true);
  Object.assign(older.annotations, { example: 'keep' });
  const values = [older, current];
  const mark = async (item: typeof current, enabled: boolean) => {
    const i = values.findIndex(
      v => v.uid === item.uid && v.resourceVersion === item.resourceVersion,
    );
    assert.notEqual(i, -1);
    values[i] = {
      ...item,
      resourceVersion: String(+item.resourceVersion + 1),
      annotations: { ...item.annotations, [defaultRegistryKey]: String(enabled) },
    };
    return values[i];
  };
  assert.equal(
    await selectDefaultRegistry(older, { list: async () => values.map(v => ({ ...v })), mark }),
    true,
  );
  assert.equal(Object.getOwnPropertyDescriptor(values[0].annotations, 'example')?.value, 'keep');
  assert.deepEqual(
    values.map(v => v.annotations[defaultRegistryKey]),
    ['true', 'false'],
  );
});

test('same-name replacement is not the selected registry', async () => {
  const target = object('original', '2025', false);
  assert.equal(
    await selectDefaultRegistry(target, {
      list: async () => [{ ...target, uid: 'replacement' }],
      mark: async () => assert.fail('must not patch recreated Secret'),
    }),
    false,
  );
});

test('concurrent promotions leave one default', async () => {
  const values = ['a', 'b', 'c'].map(uid => object(uid, '2026', uid === 'a'));
  const operations = {
    list: async () => values.map(r => ({ ...r, annotations: { ...r.annotations } })),
    mark: async (item: { uid: string; resourceVersion: string }, enabled: boolean) => {
      const i = values.findIndex(
        r => r.uid === item.uid && r.resourceVersion === item.resourceVersion,
      );
      if (i < 0) throw Error('conflict');
      values[i] = {
        ...values[i],
        resourceVersion: String(+item.resourceVersion + 1),
        annotations: { [defaultRegistryKey]: String(enabled) },
      };
      return values[i];
    },
  };
  await Promise.all([
    selectDefaultRegistry(values[1], operations),
    selectDefaultRegistry(values[2], operations),
  ]);
  assert.deepEqual(
    values.filter(r => r.annotations[defaultRegistryKey] === 'true').map(r => r.uid),
    ['c'],
  );
});
