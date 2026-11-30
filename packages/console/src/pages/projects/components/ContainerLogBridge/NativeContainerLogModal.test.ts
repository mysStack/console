import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import Module from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';

test('container logs render immediately without a zoom or mask transition', () => {
  let modal: any;
  let log: any;
  const route = require.resolve('./NativeContainerLogModal.tsx');
  const sharedSource = require.resolve('@ks-console/shared/src/index.ts');
  const oldShared = require.cache[sharedSource];
  const oldResolve = (Module as any)._resolveFilename;
  const oldTranslation = Object.getOwnPropertyDescriptor(globalThis, 't');
  Object.defineProperty(globalThis, 't', { configurable: true, value: (key: string) => key });
  try {
    (Module as any)._resolveFilename = function (name: string, ...args: any[]) {
      return name === '@ks-console/shared' ? sharedSource : oldResolve.call(this, name, ...args);
    };
    require.cache[sharedSource] = {
      id: sharedSource,
      filename: sharedSource,
      loaded: true,
      exports: {
        FullScreenModal: (props: any) => {
          modal = props;
          return props.children;
        },
        ContainerLog: (props: any) => {
          log = props;
          return null;
        },
      },
    } as any;
    delete require.cache[route];
    const { NativeContainerLogModal } = require('./NativeContainerLogModal.tsx');
    const onCancel = () => {};
    renderToStaticMarkup(
      React.createElement(NativeContainerLogModal, {
        cluster: 'host',
        namespace: 'test',
        podName: 'pod',
        containerName: 'main',
        onCancel,
      }),
    );
    assert.equal(modal.transitionName, '');
    assert.equal(modal.maskTransitionName, '');
    assert.equal(modal.visible, true);
    assert.equal(modal.onCancel, onCancel);
    assert.deepEqual(log, {
      cluster: 'host',
      namespace: 'test',
      podName: 'pod',
      containerName: 'main',
    });
  } finally {
    (Module as any)._resolveFilename = oldResolve;
    delete require.cache[route];
    if (oldShared) require.cache[sharedSource] = oldShared;
    else delete require.cache[sharedSource];
    if (oldTranslation) Object.defineProperty(globalThis, 't', oldTranslation);
    else Reflect.deleteProperty(globalThis, 't');
  }
});
