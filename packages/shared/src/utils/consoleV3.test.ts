import assert from 'node:assert';
import test from 'node:test';

import {
  assignConsoleV3UrlPrefixIfChanged,
  getConsoleV3UrlPrefix,
  getNativeDeploymentMode,
} from './consoleV3';

test('builds the absolute Wujie prefix consumed by V3 resource embeds', () => {
  assert.equal(
    getConsoleV3UrlPrefix('/test-workspace/clusters/host/projects/test-wes', '192.168.2.131:30880'),
    '//192.168.2.131:30880/consolev3/test-workspace/clusters/host/projects/test-wes',
  );
});

test('keeps the consolev3 marker that ConsoleV3ResourceList requires', () => {
  const prefix = getConsoleV3UrlPrefix('/wes/clusters/host/projects/dev-wes', 'console.local');

  assert.match(prefix, /\/consolev3\//);
  assert.match(`${prefix}/pods`, /\/consolev3\//);
});

test('skips identical Wujie prefix writes so list hosts are not remounted', () => {
  const writes: string[] = [];
  const next = '//ks.test/consolev3/ws/clusters/host/projects/ns';

  assert.equal(
    assignConsoleV3UrlPrefixIfChanged(next, next, value => writes.push(value)),
    false,
  );
  assert.deepEqual(writes, []);
  assert.equal(
    assignConsoleV3UrlPrefixIfChanged(undefined, next, value => writes.push(value)),
    true,
  );
  assert.deepEqual(writes, [next]);
});
test('native Deployment experiment is explicit and storage failures preserve old routing', () => {
  assert.equal(getNativeDeploymentMode({ getItem: () => null }), false);
  assert.equal(
    getNativeDeploymentMode({
      getItem: key => (key === 'ks-console-native-deployment-test' ? '1' : null),
    }),
    true,
  );
  assert.equal(
    getNativeDeploymentMode({
      getItem: () => {
        throw Error('storage disabled');
      },
    }),
    false,
  );
});

test('a server-enabled workload rollout can be explicitly disabled for one session', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { globals: { config: { nativeProjectWorkloadPages: true } } },
  });
  assert.equal(getNativeDeploymentMode({ getItem: () => null }), true);
  assert.equal(getNativeDeploymentMode({ getItem: () => '0' }), false);
  assert.equal(getNativeDeploymentMode({ getItem: () => '1' }), true);
});
