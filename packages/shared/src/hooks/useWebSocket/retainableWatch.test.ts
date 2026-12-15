import assert from 'node:assert/strict';
import test from 'node:test';
import { connectRetainableWatch } from './retainableWatch';

class TestWebSocket {
  static readonly OPEN = 1;
  readyState = TestWebSocket.OPEN;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: object) => void;

  receive(data: string) {
    this.onmessage?.({ data });
  }

  close() {
    this.readyState = 3;
    this.onclose?.({});
  }
}

const url = 'ws://console.test/watch/deployments';

test('retains a live watch for its own list and hands real events to the new listener', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'WebSocket');
  Object.defineProperty(globalThis, 'WebSocket', { configurable: true, value: TestWebSocket });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'WebSocket', original);
    else Reflect.deleteProperty(globalThis, 'WebSocket');
  });

  let detail = true;
  let revalidations = 0;
  const config = {
    key: '/workspace/projects/one/deployments',
    canRetain: () => detail,
    onResume: () => revalidations++,
  };
  const events: string[] = [];
  const first = connectRetainableWatch<string>(
    url,
    { onMessage: data => events.push(data) },
    config,
  );
  const socket = first.socket.client as unknown as TestWebSocket;
  socket.receive('"before"');
  first.release();
  socket.receive('"detached"');

  const second = connectRetainableWatch<string>(
    url,
    { onMessage: data => events.push(data) },
    config,
  );
  assert.equal(second.socket, first.socket);
  assert.equal(revalidations, 1);
  socket.receive('"after"');
  assert.deepEqual(events, ['before', 'after']);

  detail = false;
  second.release();
  assert.equal(socket.readyState, 3);
});

test('opens a replacement after disconnection and never resumes another project watch', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'WebSocket');
  Object.defineProperty(globalThis, 'WebSocket', { configurable: true, value: TestWebSocket });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'WebSocket', original);
    else Reflect.deleteProperty(globalThis, 'WebSocket');
  });

  let detail = true;
  const config = {
    key: '/workspace/projects/one/deployments',
    canRetain: () => detail,
    onResume: () => assert.fail('The closed or out-of-scope socket must not resume'),
  };
  const first = connectRetainableWatch(url, {}, config);
  first.release();
  first.socket.client?.close();

  const replacement = connectRetainableWatch(url, {}, config);
  assert.notEqual(replacement.socket, first.socket);
  replacement.release();

  const other = connectRetainableWatch(url, {}, { ...config, key: '/other/project/deployments' });
  assert.notEqual(other.socket, replacement.socket);
  assert.equal(replacement.socket.client?.readyState, 3);
  detail = false;
  other.release();
});
