import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { getNativeDeploymentReturnPath } from './nativeDeploymentModel';
import {
  getNativeDeploymentPaths,
  getDeploymentListRequestParams,
  isSameDeploymentPage,
  matchesDeploymentScope,
  parseScopedDeploymentYaml,
} from './nativeDeploymentModel';
const scope = {
  workspace: 'dev-workspace',
  cluster: 'host',
  namespace: 'dev-wms',
  name: 'wms-scheduling-server',
};
test('native deployment paths never escape the selected workspace and namespace', () => {
  assert.deepEqual(getNativeDeploymentPaths(scope), {
    list: '/dev-workspace/clusters/host/projects/dev-wms/deployments',
    detail: '/dev-workspace/clusters/host/projects/dev-wms/deployments/wms-scheduling-server',
  });
  assert.equal(getNativeDeploymentPaths({ ...scope, namespace: '' }), null);
});
test('detail store must match actual route identity before nested views mount', () => {
  assert.equal(
    matchesDeploymentScope(
      { cluster: 'host', namespace: 'dev-wms', name: 'wms-scheduling-server' },
      scope,
    ),
    true,
  );
  assert.equal(
    matchesDeploymentScope(
      { cluster: 'host', namespace: 'other', name: 'wms-scheduling-server' },
      scope,
    ),
    false,
  );
  assert.equal(
    matchesDeploymentScope(
      { cluster: 'remote', namespace: 'dev-wms', name: 'wms-scheduling-server' },
      scope,
    ),
    false,
  );
  assert.equal(matchesDeploymentScope({}, scope), false);
});
test('opt-in wrappers retain legacy list/detail rendering', () => {
  for (const path of ['index.tsx', 'Detail/index.tsx']) {
    const source = readFileSync(join(__dirname, path), 'utf8');
    assert.match(source, /getNativeDeploymentMode/);
    assert.match(source, /ConsoleV3(?:ResourceList|AliveEmbed)/);
  }
});

test('YAML updates require a valid Deployment object for the current namespace and name', () => {
  const scope = { namespace: 'dev-wms', name: 'wms-scheduling-server' };
  assert.equal(
    parseScopedDeploymentYaml(
      'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: wms-scheduling-server\n  namespace: dev-wms\nspec: {}',
      scope,
    ).kind,
    'Deployment',
  );
  assert.throws(() => parseScopedDeploymentYaml('invalid: [', scope));
  assert.throws(() =>
    parseScopedDeploymentYaml(
      'kind: Deployment\nmetadata:\n  name: other\n  namespace: dev-wms',
      scope,
    ),
  );
  assert.throws(() =>
    parseScopedDeploymentYaml(
      'kind: Deployment\nmetadata:\n  name: wms-scheduling-server\n  namespace: other',
      scope,
    ),
  );
});

test('application filtering uses the V3 workload label and preserves all other query parameters', () => {
  const query = { sortBy: 'updateTime', status: 'running', limit: 10, page: 2 };
  assert.deepEqual(getDeploymentListRequestParams(query), query);
  assert.deepEqual(getDeploymentListRequestParams({ ...query, app: 'my-app' }), {
    ...query,
    labelSelector: 'app.kubernetes.io/name=my-app',
  });
  assert.deepEqual(
    getDeploymentListRequestParams({ ...query, app: 'my-app', labelSelector: 'tier=backend' }),
    { ...query, labelSelector: 'tier=backend,app.kubernetes.io/name=my-app' },
  );
  assert.deepEqual(getDeploymentListRequestParams({ ...query, app: '' }), query);
});

test('deployment breadcrumb preserves same-project search and rejects foreign referrers', () => {
  const path = '/ws/clusters/host/projects/ns/deployments';
  assert.equal(
    getNativeDeploymentReturnPath(path, path + '?status=running'),
    path + '?status=running',
  );
  assert.equal(
    getNativeDeploymentReturnPath(
      path,
      '/ws/clusters/host/projects/other/deployments?status=running',
    ),
    path,
  );
  assert.equal(getNativeDeploymentReturnPath(path, 'https://example.com'), path);
});

test('preserves the order when the Deployment API reorders identical rows', () => {
  const first = { metadata: { uid: 'a', resourceVersion: '1' }, status: { replicas: 1 } };
  const second = { metadata: { uid: 'b', resourceVersion: '2' }, status: { replicas: 2 } };
  const previous = { items: [first, second], totalItems: 2 };

  assert.equal(isSameDeploymentPage(previous, { items: [second, first], totalItems: 2 }), true);
  assert.equal(isSameDeploymentPage(previous, { items: [second, first], totalItems: 3 }), false);
  assert.equal(isSameDeploymentPage(previous, { items: [second, second], totalItems: 2 }), false);
  assert.equal(isSameDeploymentPage(previous, { items: [second], totalItems: 2 }), false);
  assert.equal(isSameDeploymentPage(undefined, previous), false);
  assert.equal(isSameDeploymentPage({ items: [{}] }, { items: [{}] }), false);
  assert.equal(
    isSameDeploymentPage(previous, {
      ...previous,
      items: [second, { ...first, status: { replicas: 0 } }],
    }),
    false,
  );
  assert.equal(
    isSameDeploymentPage(previous, {
      ...previous,
      items: [second, { ...first, metadata: { uid: 'c' } }],
    }),
    false,
  );
});
