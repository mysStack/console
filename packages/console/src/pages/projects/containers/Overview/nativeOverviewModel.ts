import { nativeProjectPageEnabled } from '../../nativeProjectPage';

export function getNativeOverviewMode(storage?: Pick<Storage, 'getItem'>): boolean {
  return nativeProjectPageEnabled('overview', storage);
}

export interface ProjectScope {
  workspace: string;
  cluster: string;
  namespace: string;
}

export function getProjectResourceHref(
  scope: ProjectScope,
  resource: string,
  status?: string,
): string {
  const { workspace, cluster, namespace } = scope;
  if (!workspace || !cluster || !namespace || !resource) return '';
  return `/${workspace}/clusters/${cluster}/projects/${namespace}/${resource}${status ? '?status=' + encodeURIComponent(status) : ''}`;
}

export function getScopedWorkloadRank(
  response: any,
  metricName: string,
  scope: Pick<ProjectScope, 'namespace' | 'cluster'>,
  order: 'asc' | 'desc' = 'desc',
  limit = 5,
  workloadKind = '',
): { name: string; kind: string; value: number }[] {
  const result = response?.results?.find((item: any) => item.metric_name === metricName)?.data
    ?.result;
  if (!Array.isArray(result)) return [];
  return result
    .flatMap((item: any) => {
      const metric = item?.metric;
      if (
        !metric ||
        metric.namespace !== scope.namespace ||
        (metric.cluster && metric.cluster !== scope.cluster)
      )
        return [];
      const name = String(metric.workload || '').replace(/^\w+:/, '');
      const sample = item?.value?.[1];
      if (sample == null || String(sample).trim() === '') return [];
      const value = Number(sample);
      if (!name || !Number.isFinite(value) || value < 0) return [];
      const rawKind = String(metric.owner_kind || metric.workload_type || '');
      const normalized = rawKind.toLowerCase().replace(/s$/, '');
      if (workloadKind && normalized !== workloadKind) return [];
      const kinds: Record<string, string> = {
        deployment: 'Deployment',
        statefulset: 'StatefulSet',
        daemonset: 'DaemonSet',
        pod: 'Pod',
        job: 'Job',
        cronjob: 'CronJob',
      };
      return [{ name, kind: kinds[normalized] || rawKind, value }];
    })
    .sort((a, b) => (order === 'asc' ? a.value - b.value : b.value - a.value))
    .slice(0, limit);
}
