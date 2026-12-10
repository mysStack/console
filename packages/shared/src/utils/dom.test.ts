import assert from 'node:assert/strict';
import test from 'node:test';

import { createCenterWindowOpt } from './dom';

function terminalOptions(screen: Partial<Screen> & { availLeft?: number; availTop?: number }) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { screen } });
  try {
    return createCenterWindowOpt({ width: 1200, height: 800, scrollbars: 1, resizable: 1 });
  } finally {
    if (original) {
      Object.defineProperty(globalThis, 'window', original);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
}

test('terminal stays centered on the primary screen', () => {
  assert.equal(
    terminalOptions({ availWidth: 1536, availHeight: 912, availLeft: 0, availTop: 0 }),
    ',left=168,top=56,width=1200,height=800,scrollbars=1,resizable=1',
  );
});

test('terminal uses the negative origin of a secondary screen', () => {
  assert.equal(
    terminalOptions({ availWidth: 2560, availHeight: 1392, availLeft: -2560, availTop: 185 }),
    ',left=-1880,top=481,width=1200,height=800,scrollbars=1,resizable=1',
  );
});

test('terminal uses the screen origin on small screens and has a browser fallback', () => {
  assert.equal(
    terminalOptions({ availWidth: 1000, availHeight: 700, availLeft: -1000, availTop: 100 }),
    ',left=-1000,top=100,width=1200,height=800,scrollbars=1,resizable=1',
  );
  assert.equal(
    terminalOptions({ width: 1440, height: 900 }),
    ',left=120,top=50,width=1200,height=800,scrollbars=1,resizable=1',
  );
});
