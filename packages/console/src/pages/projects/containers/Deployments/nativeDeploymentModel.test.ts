import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import {
  getNativeDeploymentPaths,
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
