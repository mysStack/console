import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDeploymentRankParams,
  getDeploymentSeriesParams,
  getDeploymentRankRows,
  getDeploymentMetricSeries,
} from './nativeMonitorModel';
const scope = { cluster: 'host', namespace: 'ns', name: 'app' };

test('ranking and history are strictly scoped and empty Pod sets never issue a broad query', () => {
  assert.deepEqual(getDeploymentRankParams(scope, 'pod_cpu_usage', 5, 1), {
    cluster: 'host',
    namespace: 'ns',
    workload_kind: 'deployment',
    workload_name: 'app',
    metrics_filter: 'pod_cpu_usage$',
    sort_metric: 'pod_cpu_usage',
    limit: 5,
    page: 1,
  });
  assert.equal(getDeploymentSeriesParams(scope, [], ['pod_cpu_usage'], {}), undefined);
  const params = getDeploymentSeriesParams(scope, ['app-a', 'app.b'], ['pod_cpu_usage'], {
    start: 1,
    end: 2,
    step: '60s',
    times: 1,
    namespace: 'other',
  });
  assert.equal(params?.namespace, 'ns');
  assert.equal(params?.resources_filter, '^(app-a|app\\.b)$');
  assert.ok(new RegExp(params!.resources_filter).test('app.b'));
  assert.equal(new RegExp(params!.resources_filter).test('appxb'), false);
  assert.equal(new RegExp(params!.resources_filter).test('app-a-old'), false);
});

test('drops mismatched namespace, cluster, workload and unselected history series', () => {
  const make = (pod: string, labels: Record<string, string> = {}) => ({
    metric: { pod, namespace: 'ns', ...labels },
    value: [1, '2'],
    values: [[1, '2']],
  });
  const result = [
    make('app-a'),
    make('app-b'),
    make('foreign', { namespace: 'other' }),
    make('foreign2', { cluster: 'other' }),
    make('foreign3', { workload_name: 'other' }),
    make('app-a'),
  ];
  const body = { results: [{ metric_name: 'pod_cpu_usage', data: { result } }] };
  assert.deepEqual(
    getDeploymentRankRows(body, 'pod_cpu_usage', scope).map(x => x.pod),
    ['app-a', 'app-b'],
  );
  assert.deepEqual(
    getDeploymentMetricSeries(body, 'pod_cpu_usage', scope, ['app-b']).map(x => x.metric?.pod),
    ['app-b'],
  );
});
