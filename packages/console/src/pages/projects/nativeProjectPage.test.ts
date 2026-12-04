import assert from 'node:assert/strict';
import test from 'node:test';
import { nativeProjectPageEnabled } from './nativeProjectPage';

test('the host enables only pod pages by default and keeps explicit session overrides', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  for (const enabled of [true, false]) {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        globals: { config: { nativeProjectPodPages: enabled } },
        get sessionStorage() {
          throw Error('storage unavailable');
        },
      },
    });
    for (const page of ['overview', 'pod-list', 'pod-detail'] as const) {
      const expectedDefault = enabled && page !== 'overview';
      assert.equal(nativeProjectPageEnabled(page), expectedDefault);
      for (const [value, expected] of [
        [null, expectedDefault],
        ['1', true],
        ['0', false],
      ] as const) {
        const getItem = (key: string) => {
          assert.equal(key, `ks-console-native-${page}-test`);
          return value;
        };
        assert.equal(nativeProjectPageEnabled(page, { getItem }), expected);
      }
    }
  }
});
