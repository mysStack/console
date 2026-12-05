import assert from 'node:assert/strict';
import test from 'node:test';
import { getProjectBootstrapScope, ProjectScopeBootstrapQueue } from './projectScopeBootstrap';

const scope = {
  userName: 'alice',
  workspace: 'dev-workspace',
  cluster: 'host',
  namespace: 'dev-wms',
};
const path = '/dev-workspace/clusters/host/projects/dev-wms/deployments/wms-scheduling-server/env';
const defer = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return { promise, resolve };
};
const loaders = () => ({
  project: async () => 'project',
  cluster: async () => 'cluster',
  workspaceRoles: async () => ['workspace'],
  projectRoles: async () => ['project'],
});

test('only authenticated, known legacy Deployment detail routes may warm scope', () => {
  assert.deepEqual(getProjectBootstrapScope(path, 'alice'), scope);
  assert.equal(getProjectBootstrapScope(path, '', false), undefined);
  assert.equal(getProjectBootstrapScope(path, 'alice', true), undefined);
  for (const denied of [
    '/login',
    '/dashboard',
    '/workspaces',
    '/x/clusters/host/projects/dev-wms/deployments',
    '/x/clusters/host/projects/dev-wms/deployments/d/extension-tab',
    '/consolev3' + path,
    '/x/clusters/host/projects/%2F/deployments/d/env',
  ]) {
    assert.equal(getProjectBootstrapScope(denied, 'alice'), undefined, denied);
  }
});

test('starts all four independent reads immediately, takes pending response once', async () => {
  const q = new ProjectScopeBootstrapQueue(() => 100);
  const p = defer<string>();
  let launched = 0;
  const l = loaders();
  q.start(scope, {
    ...l,
    project: () => {
      launched++;
      return p.promise;
    },
    cluster: async () => {
      launched++;
      return 'cluster';
    },
  });
  const taken = q.take(scope, 'project', async () => 'unexpected');
  await Promise.resolve();
  assert.equal(launched, 2);
  p.resolve('project');
  assert.equal(await taken, 'project');
  assert.equal(await q.take(scope, 'project', async () => 'fresh'), 'fresh');
});

test('never transfers data across user, namespace, workspace or cluster, and clears superseded data', async () => {
  for (const other of [
    { ...scope, userName: 'bob' },
    { ...scope, namespace: 'other' },
    { ...scope, workspace: 'other' },
    { ...scope, cluster: 'remote' },
  ]) {
    const q = new ProjectScopeBootstrapQueue(() => 0);
    q.start(scope, loaders());
    assert.deepEqual(await q.take(other, 'projectRoles', async () => ['fresh']), ['fresh']);
    assert.deepEqual(await q.take(scope, 'projectRoles', async () => ['fresh']), ['fresh']);
  }
});

test('finished authorization results expire after one second, pending reads are bounded', async () => {
  let now = 0;
  const q = new ProjectScopeBootstrapQueue(() => now);
  q.start(scope, loaders());
  await new Promise(resolve => setImmediate(resolve));
  now = 1_001;
  assert.deepEqual(await q.take(scope, 'workspaceRoles', async () => ['fresh']), ['fresh']);
  const q2 = new ProjectScopeBootstrapQueue(() => now);
  q2.start(scope, { ...loaders(), projectRoles: () => new Promise(() => {}) });
  now += 8_001;
  assert.deepEqual(await q2.take(scope, 'projectRoles', async () => ['fresh']), ['fresh']);
});

test('a failed server permission request remains a rejection and never grants rules', async () => {
  const q = new ProjectScopeBootstrapQueue(() => 0);
  q.start(scope, {
    ...loaders(),
    projectRoles: async () => {
      throw Error('403');
    },
  });
  await assert.rejects(
    q.take(scope, 'projectRoles', async () => ['should not be used']),
    /403/,
  );
});
