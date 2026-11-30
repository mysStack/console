import assert from 'node:assert/strict';
import test from 'node:test';
import { getEventQueryKey } from './queryKey';

const deployment = {
  module: 'deployments',
  cluster: 'host',
  namespace: 'project-a',
  name: 'example',
  uid: 'resource-a',
  kind: 'Deployment',
};

test('event query cache is isolated by cluster, namespace, name, and UID', () => {
  const key = getEventQueryKey(deployment);
  assert.deepEqual(getEventQueryKey({ ...deployment }), key);
  for (const change of [
    { cluster: 'member' },
    { namespace: 'project-b' },
    { name: 'another' },
    { uid: 'replacement-resource' },
    { module: 'statefulsets', kind: 'StatefulSet' },
  ]) {
    assert.notDeepEqual(getEventQueryKey({ ...deployment, ...change }), key);
  }
});

test('event query cache also accounts for a resolved resource kind', () => {
  assert.notDeepEqual(
    getEventQueryKey(deployment),
    getEventQueryKey({ ...deployment, kind: 'OtherKind' }),
  );
});
