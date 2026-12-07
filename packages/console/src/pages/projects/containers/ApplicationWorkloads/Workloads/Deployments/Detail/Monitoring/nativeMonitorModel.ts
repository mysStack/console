export interface DeploymentMonitorScope {
  cluster: string;
  namespace: string;
  name: string;
}

export interface MetricSeries {
  metric?: Record<string, unknown>;
  value?: [number, string];
  values?: [number, string][];
}

const safeScope = (scope: DeploymentMonitorScope) => {
  if (!scope.cluster || !scope.namespace || !scope.name) throw new Error('Missing workload scope');
  return {
    cluster: scope.cluster,
    namespace: scope.namespace,
    workload_kind: 'deployment',
    workload_name: scope.name,
  };
};

export function getDeploymentRankParams(
  scope: DeploymentMonitorScope,
  metric: string,
  limit: number,
  page: number,
) {
  return { ...safeScope(scope), metrics_filter: metric + '$', sort_metric: metric, limit, page };
}

const exactRegex = (names: string[]) =>
  '^(' + names.map(name => name.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&')).join('|') + ')$';

export function getDeploymentSeriesParams(
  scope: DeploymentMonitorScope,
  pods: string[],
  metrics: string[],
  range: Record<string, unknown>,
) {
  if (!pods.length || !metrics.length) return undefined;
  return {
    ...safeScope(scope),
    start: range.start,
    end: range.end,
    step: range.step,
    times: range.times,
    resources_filter: exactRegex(pods),
    metrics_filter: exactRegex(metrics),
  };
}

const getMetric = (body: any, metric: string) =>
  (Array.isArray(body) ? body : body?.results)?.find((item: any) => item?.metric_name === metric) ||
  (body?.metric_name === metric ? body : undefined);

function belongsToScope(series: MetricSeries, scope: DeploymentMonitorScope) {
  const labels = series?.metric;
  if (!labels || typeof labels.pod !== 'string' || !labels.pod) return false;
  return (
    (!labels.namespace || labels.namespace === scope.namespace) &&
    (!labels.cluster || labels.cluster === scope.cluster) &&
    (!labels.workload_name || labels.workload_name === scope.name) &&
    (!labels.workload_kind || String(labels.workload_kind).toLowerCase() === 'deployment')
  );
}

/** The API is explicitly workload-scoped, and returned rows are checked again before rendering. */
export function getDeploymentRankRows(
  body: unknown,
  metric: string,
  scope: DeploymentMonitorScope,
) {
  const result = getMetric(body, metric)?.data?.result;
  if (!Array.isArray(result)) return [];
  const seen = new Set<string>();
  return result.flatMap((series: MetricSeries) => {
    if (!belongsToScope(series, scope)) return [];
    const pod = String(series.metric?.pod);
    if (seen.has(pod)) return [];
    seen.add(pod);
    return [{ pod, value: Number(series.value?.[1]) }];
  });
}

export function getDeploymentMetricSeries(
  body: unknown,
  metric: string,
  scope: DeploymentMonitorScope,
  pods: string[],
) {
  const result = getMetric(body, metric)?.data?.result;
  if (!Array.isArray(result) || !pods.length) return [];
  const allowed = new Set(pods);
  return result.filter(
    (series: MetricSeries) =>
      belongsToScope(series, scope) &&
      allowed.has(String(series.metric?.pod)) &&
      Array.isArray(series.values) &&
      series.values.length,
  ) as MetricSeries[];
}
