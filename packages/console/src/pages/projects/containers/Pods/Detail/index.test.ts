import assert from 'node:assert/strict';
import test from 'node:test';
import type { TestContext } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const scope = { workspace: 'ws', cluster: 'host', namespace: 'ns', podName: 'test-pod' };
const hostPath = '/ws/clusters/host/projects/ns/pods/test-pod';
function renderPodDetail(t: TestContext, pathname = hostPath + '/resource-status') {
  let props: any;
  let redirect: any;
  const events: string[] = [];
  const host = Object.assign(new EventTarget(), {
    location: { host: 'ks.test', pathname, search: '?x=1', hash: '#probe' },
    sessionStorage: { getItem: () => null },
  });
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  const stubs: Record<string, any> = {
    'react-router-dom': {
      useParams: () => scope,
      useLocation: () => ({
        pathname,
        search: '?x=1',
        hash: '#probe',
        state: { podReferrer: '/ws/clusters/host/projects/ns/deployments/web/resource-status' },
      }),
      Navigate: (value: any) => {
        redirect = value;
        return null;
      },
    },
    '@kubed/components': { Loading: () => null },
    '../../../../../components/ConsoleV3AliveEmbed': {
      __esModule: true,
      default: (value: any) => {
        props = value;
        return null;
      },
    },
    '../../../components/ContainerLogBridge/useV3ContainerLogBridge': {
      useV3ContainerLogBridge: () => ({
        bindContainerLog: () => {
          events.push('bind');
          return () => events.push('unbind');
        },
        modal: null,
      }),
    },
  };
  const file = require.resolve('./index.tsx');
  const saved = new Map<string, any>();
  try {
    for (const [name, exports] of Object.entries(stubs)) {
      const id = require.resolve(name);
      saved.set(id, require.cache[id]);
      require.cache[id] = { id, filename: id, loaded: true, exports } as any;
    }
    delete require.cache[file];
    const PodDetail = require('./index.tsx').default;
    renderToStaticMarkup(React.createElement(PodDetail));
    return { props, events, redirect };
  } finally {
    delete require.cache[file];
    for (const [id, value] of saved) {
      if (value) require.cache[id] = value;
      else delete require.cache[id];
    }
  }
}

test('activating a reused Pod detail binds its native container log action', t => {
  const { props, events } = renderPodDetail(t);
  assert.equal(props.url, '//ks.test/consolev3' + hostPath + '/resource-status?x=1#probe');
  assert.equal(typeof props.activated, 'function');
  props.activated({});
  assert.deepEqual(events, ['bind']);
  props.afterUnmount();
  assert.deepEqual(events, ['bind', 'unbind']);
});

test('reactivating a Pod detail replaces its listener and cleanup is idempotent', t => {
  const { props, events } = renderPodDetail(t, hostPath + '/events');
  assert.equal(props.url, '//ks.test/consolev3' + hostPath + '/events?x=1#probe');
  props.afterMount({});
  props.activated({});
  props.afterUnmount();
  props.afterUnmount();
  assert.deepEqual(events, ['bind', 'unbind', 'bind', 'unbind']);
});

test('base Pod routes replace the entry before starting V3 and retain navigation state', t => {
  const { props, redirect } = renderPodDetail(t, hostPath);
  assert.equal(props, undefined);
  assert.deepEqual(redirect.to, {
    pathname: hostPath + '/resource-status',
    search: '?x=1',
    hash: '#probe',
  });
  assert.equal(redirect.replace, true);
  assert.ok(redirect.state.podReferrer.endsWith('/deployments/web/resource-status'));
});
