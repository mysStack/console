/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPodDetailPaths,
  getNativePodDetailMode,
  getPodReturnPath,
  getPodVolumeRows,
  matchesPodScope,
  normalizePodDetailPath,
} from './nativePodModel';

const scope = {
  workspace: 'workspace-a',
  cluster: 'host',
  namespace: 'project-a',
  podName: 'pod-a',
};
const project = '/workspace-a/clusters/host/projects/project-a';
const paths = {
  project,
  list: project + '/pods',
  detail: project + '/pods/pod-a',
  status: project + '/pods/pod-a/resource-status',
};
test('native details use a complete project scope and opt-in only', () => {
  assert.deepEqual(getPodDetailPaths(scope), paths);
  assert.equal(getPodDetailPaths({ ...scope, namespace: undefined }), null);
  assert.equal(getNativePodDetailMode({ getItem: () => null }), false);
  assert.equal(
    getNativePodDetailMode({
      getItem: key => (key === 'ks-console-native-pod-detail-test' ? '1' : null),
    }),
    true,
  );
  assert.equal(
    getNativePodDetailMode({
      getItem: () => {
        throw Error('storage unavailable');
      },
    }),
    false,
  );
});
test('base and repeated Pod navigation normalize to the resource-status tab', () => {
  assert.equal(normalizePodDetailPath(paths.detail, paths), paths.status);
  assert.equal(normalizePodDetailPath(paths.detail + '/', paths), paths.status);
  assert.equal(normalizePodDetailPath(paths.status, paths), paths.status);
  assert.equal(
    normalizePodDetailPath(paths.detail + '/metadata', paths),
    paths.detail + '/metadata',
  );
  assert.equal(
    normalizePodDetailPath(paths.detail + '/containers/main', paths),
    paths.detail + '/containers/main',
  );
});
test('scope matching requires cluster, namespace, pod name and UID', () => {
  const value = { cluster: 'host', namespace: 'project-a', name: 'pod-a', uid: 'uid-a' };
  assert.equal(matchesPodScope(value, scope), true);
  assert.equal(matchesPodScope({ ...value, uid: '' }, scope), false);
  assert.equal(matchesPodScope({ ...value, cluster: 'other' }, scope), false);
  assert.equal(matchesPodScope({ ...value, namespace: 'project-b' }, scope), false);
  assert.equal(matchesPodScope({ ...value, name: 'pod-b' }, scope), false);
});
test('the Pod breadcrumb can return to its same-project workload and rejects stale foreign referrers', () => {
  const workload = project + '/deployments/web/resource-status';
  assert.equal(getPodReturnPath(workload, paths), workload);
  assert.equal(
    getPodReturnPath(project + '/services/web/resource-status', paths),
    project + '/services/web/resource-status',
  );
  assert.equal(
    getPodReturnPath('/workspace-a/clusters/other/projects/project-a/deployments/web', paths),
    paths.list,
  );
  assert.equal(getPodReturnPath(project + '/../project-b/deployments/web', paths), paths.list);
  assert.equal(getPodReturnPath('https://example.org/' + project, paths), paths.list);
  assert.equal(getPodReturnPath(paths.status, paths), paths.list);
});
test('volume rows join mounts by spec volume name, including init containers, without mutating originals', () => {
  const volumes = [
    { name: 'data', persistentVolumeClaim: { claimName: 'claim-a' } },
    { name: 'config', configMap: { name: 'config-a' } },
    { name: 'local', hostPath: { path: '/data' } },
  ];
  const containers = [
    { name: 'app', volumeMounts: [{ name: 'data', mountPath: '/app', readOnly: false }] },
  ];
  const initContainers = [
    { name: 'init', volumeMounts: [{ name: 'data', mountPath: '/init', readOnly: true }] },
  ];
  const before = JSON.stringify(volumes);
  const rows = getPodVolumeRows(
    volumes,
    [{ mountName: 'data', name: 'claim-a', capacity: '1Gi', storageClassName: 'storage' }],
    containers,
    initContainers,
  );
  assert.equal(rows[0].name, 'data');
  assert.equal(rows[0].claimName, 'claim-a');
  assert.equal(rows[0].capacity, '1Gi');
  assert.deepEqual(rows[0].mounts, [
    { container: 'app', init: false, path: '/app', readOnly: false },
    { container: 'init', init: true, path: '/init', readOnly: true },
  ]);
  assert.equal(rows[1].source, 'config-a');
  assert.equal(rows[2].source, '/data');
  assert.equal(JSON.stringify(volumes), before);
  assert.equal(getPodVolumeRows(volumes, [], containers, initContainers)[0].claimName, 'claim-a');
  assert.deepEqual(getPodVolumeRows(undefined, [], [], []), []);
});
