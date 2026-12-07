import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ACTIONS_APP,
  initialActionState,
  isDeploymentEditorStarting,
  transitionAction,
  getInitialActionHint,
} from './lifecycle';

const source = readFileSync(__filename.replace(/[^/]+$/, 'index.tsx'), 'utf8');
const first = { action: 'workload.create', restParams: { namespace: 'project-a' } };
const second = { action: 'workload.template.edit', restParams: { namespace: 'project-b' } };
const ready = { type: 'ready', name: ACTIONS_APP, current: true } as const;

test('the host waits for the Actions registry, and dispatches only after readiness', () => {
  const loading = transitionAction(initialActionState, { type: 'open', request: first });
  assert.equal(loading.phase, 'loading');
  assert.equal(
    transitionAction(loading, { type: 'ready', name: 'consolev3', current: true }),
    loading,
  );
  assert.equal(transitionAction(loading, { ...ready, current: false }), loading);
  assert.equal(transitionAction(loading, { type: 'modal', open: false }), loading);
  const opening = transitionAction(loading, ready);
  assert.deepEqual(opening, { phase: 'opening', request: first });
  assert.equal(transitionAction(opening, ready), opening);
  const open = transitionAction(opening, { type: 'modal', open: true });
  assert.equal(open.phase, 'open');
  assert.deepEqual(transitionAction(open, { type: 'modal', open: false }), initialActionState);
});

test('duplicate requests do not replace the selected action or dispatch twice', () => {
  const loading = transitionAction(initialActionState, { type: 'open', request: first });
  assert.equal(transitionAction(loading, { type: 'open', request: second }), loading);
  const opening = transitionAction(loading, ready);
  assert.equal(transitionAction(opening, { type: 'open', request: second }), opening);
  const open = transitionAction(opening, { type: 'modal', open: true });
  assert.equal(transitionAction(open, { type: 'open', request: second }), open);
});

test('cancelling startup discards the action even if the child becomes ready later', () => {
  const loading = transitionAction(initialActionState, { type: 'open', request: first });
  const cancelled = transitionAction(loading, { type: 'cancel' });
  assert.deepEqual(cancelled, { phase: 'cancelled' });
  assert.deepEqual(transitionAction(cancelled, ready), initialActionState);
  assert.deepEqual(transitionAction(cancelled, { type: 'timeout' }), initialActionState);
  const reopened = transitionAction(cancelled, { type: 'open', request: second });
  assert.deepEqual(transitionAction(reopened, ready), { phase: 'opening', request: second });
});

test('a startup timeout never sends a late action and can be dismissed for a fresh attempt', () => {
  const loading = transitionAction(initialActionState, { type: 'open', request: first });
  const failed = transitionAction(loading, { type: 'timeout' });
  assert.deepEqual(failed, { phase: 'failed', request: first });
  assert.equal(transitionAction(failed, ready), failed);
  const idle = transitionAction(failed, { type: 'cancel' });
  assert.deepEqual(idle, initialActionState);
  assert.deepEqual(transitionAction(idle, { type: 'open', request: second }), {
    phase: 'loading',
    request: second,
  });
  const opening = transitionAction(loading, ready);
  assert.equal(transitionAction(opening, { type: 'timeout' }).phase, 'failed');
});

test('the host connects readiness, the action registry, and the modal lifecycle', () => {
  assert.match(source, /initialAction: getInitialActionHint\(state\)/);
  assert.match(source, /beforeLoad=\{rememberWindow\}/);
  assert.match(source, /bus\.\$on\('loadCompleted', onReady\)/);
  assert.match(source, /bus\.\$emit\('triggerAction'/);
  assert.match(source, /data-test="console-v3-actions-layer"/);
  assert.match(source, /data-test="console-v3-actions-startup"/);
  assert.match(source, /v3ActionModal/);
  assert.doesNotMatch(source, /setTimeout\(flush/);
  assert.doesNotMatch(source, /\{\.\.\.lifecycles\}/);
});

test('hints only the workload template editor without exposing request data', () => {
  assert.equal(getInitialActionHint(initialActionState), undefined);
  assert.equal(getInitialActionHint({ phase: 'loading', request: first }), undefined);
  assert.equal(
    getInitialActionHint({ phase: 'loading', request: second }),
    'workload.template.edit',
  );
  assert.equal(getInitialActionHint({ phase: 'cancelled' }), undefined);
});

test('only a pending Deployment editor waits on the detail page until its form opens', () => {
  const request = {
    action: 'workload.template.edit',
    restParams: { v3Module: 'workload', v3StoreParams: 'deployments' },
  };
  for (const phase of ['loading', 'opening'] as const) {
    assert.equal(isDeploymentEditorStarting({ phase, request }), true);
    assert.equal(isDeploymentEditorStarting({ phase, request: first }), false);
    assert.equal(
      isDeploymentEditorStarting({
        phase,
        request: { ...request, restParams: { ...request.restParams, v3StoreParams: 'daemonsets' } },
      }),
      false,
    );
  }
  assert.equal(isDeploymentEditorStarting({ phase: 'failed', request }), false);
  assert.equal(isDeploymentEditorStarting({ phase: 'open', request }), false);
  assert.equal(isDeploymentEditorStarting(initialActionState), false);
});
