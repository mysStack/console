import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getNativeDeploymentContainers,
  getExplicitConfigMapTargets,
  getNativeExplicitEnvironmentRows,
} from './nativeEnvModel';

test('native env uses exact original init and work containers without borrowing stale mapped containers', () => {
  const raw = {
    _originData: {
      spec: {
        template: {
          spec: {
            initContainers: [{ name: 'init', envFrom: [{ configMapRef: { name: 'init-map' } }] }],
            containers: [
              {
                name: 'work',
                env: [{ name: 'A', value: 'one' }],
                envFrom: [{ secretRef: { name: 'ref' } }],
              },
            ],
          },
        },
      },
    },
    containers: [{ name: 'stale' }],
  };
  assert.deepEqual(
    getNativeDeploymentContainers(raw).map(item => [
      item.type,
      item.name,
      item.env.length,
      item.envFrom.length,
    ]),
    [
      ['init', 'init', 0, 1],
      ['work', 'work', 1, 1],
    ],
  );
});

test('explicit env resolves only ConfigMaps, masks Secret refs regardless of variable name, and keeps denied refs visible', () => {
  const env = [
    { name: 'PASSWORD_ONE', value: 'synthetic-private' },
    { name: 'TOKEN', valueFrom: { secretKeyRef: { name: 'fake-secret', key: 'a' } } },
    { name: 'PUBLIC', valueFrom: { configMapKeyRef: { name: 'map', key: 'value' } } },
    { name: 'OTHER', valueFrom: { configMapKeyRef: { name: 'map', key: 'absent' } } },
    { name: 'MISSING', valueFrom: { configMapKeyRef: { name: 'gone', key: 'value' } } },
    { name: 'POD_NAME', valueFrom: { fieldRef: { fieldPath: 'metadata.name' } } },
    { name: 'EMPTY', value: '' },
  ];
  assert.deepEqual(getExplicitConfigMapTargets(env), ['gone', 'map']);
  assert.deepEqual(
    getNativeExplicitEnvironmentRows(env, new Map([['map', { value: 'visible' }]])),
    [
      { name: 'PASSWORD_ONE', value: '******' },
      { name: 'TOKEN', value: '******' },
      { name: 'PUBLIC', value: 'visible' },
      { name: 'OTHER', value: '—' },
      { name: 'MISSING', value: '—' },
      { name: 'POD_NAME', value: 'metadata.name' },
      { name: 'EMPTY', value: '' },
    ],
  );
});
