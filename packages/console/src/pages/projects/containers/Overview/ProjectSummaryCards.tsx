import React, { useState } from 'react';
import { get } from 'lodash';
import { Link } from 'react-router-dom';
import { useQuery } from 'react-query';
import styled from 'styled-components';
import {
  ClusterAliasName,
  formatTime,
  FormattedNamespace,
  getDisplayName,
  getSuitableValue,
  hasPermission,
  Icon,
  roleStore,
  userStore,
  request,
  getWorkspacesAliasName,
} from '@ks-console/shared';
import { useQueryProjectQuotaAndStatus } from '../../../clusters/stores/project';
import { useQueryProjectMonitor } from '../../../clusters/stores/monitor/projectMonitor';
import { getProjectResourceCounts } from '../../../clusters/containers/Projects/detail/ResourceStatus/AppResource';
import PhysicalResourceItem from '../../../clusters/containers/Projects/detail/ResourceStatus/PhysicalResourceItem';
import { getProjectResourceHref, ProjectScope } from './nativeOverviewModel';
import { OverviewSurface } from './nativeOverviewStyles';

const Card = styled(OverviewSurface)`
  padding: 12px;
  strong {
    font-weight: 600;
  }
  h4 {
    margin: 0 0 8px;
    font-size: 14px;
    color: #36435c;
  }
  h5 {
    margin: 10px 0 6px;
  }
`;
const Grid = styled.div<{ $columns: number }>`
  display: grid;
  grid-template-columns: repeat(${p => p.$columns}, minmax(0, 1fr));
  gap: 12px;
  & > div,
  & > a,
  & > button {
    min-width: 0;
    min-height: 64px;
    padding: 12px;
    display: flex;
    align-items: center;
    gap: 12px;
    background: #f9fbfd;
    border: 0;
    border-radius: 4px;
    text-align: left;
    color: #242e42;
  }
  & > a:hover,
  & > button:hover {
    background: #eff4f9;
  }
  & > button {
    cursor: pointer;
  }
  & > button[aria-pressed='true'] {
    background: #242e42;
    color: white;
  }
  svg {
    flex-shrink: 0;
  }
  small {
    display: block;
    font-size: 12px;
    color: #79879c;
  }
  strong {
    display: block;
    overflow-wrap: anywhere;
  }
  @media (max-width: 650px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;
const Name = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  background: #242e42;
  color: white;
  padding: 12px;
  border-radius: 4px;
  margin-bottom: 12px;
  strong {
    font-size: 18px;
  }
  min-height: 72px;
  strong,
  small {
    display: block;
    overflow-wrap: anywhere;
  }
`;
const Trend = styled(PhysicalResourceItem)`
  height: 200px;
  background: #f9fbfd;
  margin-top: 8px;
  .chart-name {
    color: #36435c;
  }
`;
const EmptyTrend = styled.div`
  min-height: 200px;
  margin-top: 8px;
  background: #f9fbfd;
  display: grid;
  place-items: center;
  color: #79879c;
`;
const metrics = [
  { label: 'CPU', type: 'cpu', name: 'namespace_cpu_usage', total: 'namespace_cpu_requests_hard' },
  {
    label: 'MEMORY',
    type: 'memory',
    name: 'namespace_memory_usage',
    total: 'namespace_memory_requests_hard',
  },
  {
    label: 'PERSISTENT_VOLUME',
    type: 'memory',
    name: 'namespace_pvc_bytes_used',
    total: 'namespace_pvc_bytes_total',
  },
];
const storageTypes = ['all', 'block', 'file', 'object', 'undefined'] as const;
const storageLabels = ['ALL', 'BLOCK_STORAGE', 'FILE_STORAGE', 'OBJECT_STORAGE', 'UNKNOWN'];
const MetricBox = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  article {
    position: relative;
    min-width: 0;
  }
  button {
    background: #f9fbfd;
    color: #36435c;
    border: 0;
    border-radius: 4px;
    padding: 12px;
    width: 100%;
    text-align: left;
    cursor: pointer;
    min-height: 86px;
  }
  button[aria-pressed='true'] {
    color: white;
    background: #242e42;
  }
  strong {
    display: block;
    margin: 10px 0 4px;
    font-size: 15px;
  }
  progress {
    width: 100%;
    height: 4px;
    border: 0;
    border-radius: 4px;
    overflow: hidden;
    appearance: none;
    &::-webkit-progress-bar {
      background: #eff4f9;
      border-radius: 4px;
    }
    &::-webkit-progress-value {
      background: #55bc8a;
    }
    accent-color: #55bc8a;
  }
  select {
    position: absolute;
    right: 8px;
    top: 8px;
    border: 1px solid #abb4be;
    border-radius: 4px;
    color: #36435c;
    max-width: 42%;
    font-size: 12px;
  }
  @media (max-width: 800px) {
    grid-template-columns: 1fr;
  }
`;
export function ProjectUsage({ scope }: { scope: ProjectScope }) {
  const [selected, setSelected] = useState(0);
  const [storage, setStorage] = useState<string>('all');
  const prefix = storage === 'all' ? 'namespace_' : 'namespace_' + storage + '_storage_';
  const items = [
    metrics[0],
    metrics[1],
    { ...metrics[2], name: prefix + 'pvc_bytes_used', total: prefix + 'pvc_bytes_total' },
  ];
  const query = useQueryProjectMonitor({
    ...scope,
    namespaces_filter: scope.namespace,
    metrics: items.flatMap(m => [m.name, m.total]),
    step: '360s',
    times: 40,
    fillZero: false,
  });
  const capacity = useQuery(
    ['overview-cluster-capacity', scope.cluster],
    () =>
      request.get('kapis/monitoring.kubesphere.io/v1beta1/cluster_metrics', {
        params: {
          cluster: scope.cluster,
          metrics_filter: 'cluster_cpu_total|cluster_memory_total',
        },
        headers: { 'x-ignore-error-notify': 'true' },
      }),
    { staleTime: 60000, retry: false },
  );
  function series(key: string) {
    const all = get(query.data, [key, 'data', 'result'], []) as {
      metric?: { namespace?: string; cluster?: string };
      values?: [number, string][];
      value?: [number, string];
    }[];
    return (all || []).filter(
      row =>
        row.metric?.namespace === scope.namespace &&
        (!row.metric.cluster || row.metric.cluster === scope.cluster),
    );
  }
  function last(row?: { values?: [number, string][]; value?: [number, string] }) {
    const raw = row?.values?.slice(-1)[0]?.[1] ?? row?.value?.[1];
    return raw != null && Number.isFinite(Number(raw)) ? Number(raw) : undefined;
  }
  const metric = items[selected];
  const history = series(metric.name);
  // The shared CPU formatter rounds fractions of a millicore down to zero.
  const chartSeries =
    selected === 0
      ? history.map(row => ({
          ...row,
          values: row.values?.map(([time, v]) => [time, String(Number(v) * 1000)]),
        }))
      : history;
  return (
    <Card data-test="project-usage">
      <h4>{t('RESOURCE_USAGE')}</h4>
      <MetricBox>
        {items.map((m, i) => {
          const used = last(series(m.name)[0]);
          const clusterKey = i === 0 ? 'cluster_cpu_total' : 'cluster_memory_total';
          const clusterMetric = get(capacity.data, 'results', []).find(
            (r: { metric_name: string }) => r.metric_name === clusterKey,
          );
          const total =
            last(series(m.total)[0]) ??
            (i < 2 ? last(clusterMetric?.data?.result?.[0]) : undefined);
          const display = (v: number | undefined) =>
            v === undefined
              ? '–'
              : i === 0 && v > 0 && v < 0.001
                ? '<1 m'
                : getSuitableValue(v, m.type);
          return (
            <article key={m.label}>
              <button type="button" aria-pressed={i === selected} onClick={() => setSelected(i)}>
                <Icon name={['cpu', 'memory', 'storage'][i]} size={16} /> {t(m.label)}
                <strong>
                  {display(used)} / {display(total)}
                </strong>
                <progress max={1} value={total && used != null ? Math.min(1, used / total) : 0} />
              </button>
              {i === 2 && (
                <select
                  aria-label={t('STORAGE_TYPE')}
                  value={storage}
                  onChange={e => {
                    setStorage(e.target.value);
                    setSelected(2);
                  }}
                >
                  {storageTypes.map((k, n) => (
                    <option key={k} value={k}>
                      {t(storageLabels[n])}
                    </option>
                  ))}
                </select>
              )}
            </article>
          );
        })}
      </MetricBox>
      {chartSeries.some(row => row.values?.length) ? (
        <Trend
          key={metric.name}
          title={selected === 0 ? t('CPU') + ' (m)' : t(metric.label)}
          type={selected === 0 ? '' : metric.type}
          metrics={chartSeries}
        />
      ) : (
        <EmptyTrend role="status">{t(query.isLoading ? 'LOADING' : 'NO_DATA')}</EmptyTrend>
      )}
    </Card>
  );
}

export function ProjectCounts({ scope }: { scope: ProjectScope }) {
  const [quota, status] = useQueryProjectQuotaAndStatus(scope);
  return (
    <Card
      data-test="native-overview-counts"
      data-ready={quota.isSuccess && status.isSuccess ? 'true' : 'false'}
    >
      <Grid $columns={3}>
        {getProjectResourceCounts(quota.data ?? {}, status.data ?? {}).map(row => (
          <Link
            key={row.key}
            data-test={'native-overview-resource-' + row.key}
            to={getProjectResourceHref(scope, row.routeName)}
          >
            <Icon name={row.icon} size={40} />
            <div>
              <strong>{row.num ?? '–'}</strong>
              <small>{t(row.name + '_PL')}</small>
            </div>
          </Link>
        ))}
      </Grid>
    </Card>
  );
}

export function ProjectInfo({
  scope,
  detail,
}: {
  scope: ProjectScope;
  detail: FormattedNamespace;
}) {
  return (
    <Card data-test="native-overview-base">
      <Name>
        <Icon name="project" size={40} />
        <div>
          <strong>{getDisplayName(detail)}</strong>
          <small>{detail.description || '–'}</small>
        </div>
      </Name>
      <h4>{t('BASIC_INFORMATION')}</h4>
      <Grid $columns={2}>
        <div>
          <span>
            <strong>
              <ClusterAliasName cluster={scope.cluster} />
            </strong>
            <small>{t('CLUSTER')}</small>
          </span>
        </div>
        <Link to={'/workspaces/' + scope.workspace + '/overview'}>
          <span>
            <strong>{getWorkspacesAliasName(scope.workspace)}</strong>
            <small>{t('WORKSPACE')}</small>
          </span>
        </Link>
        <div>
          <span>
            <strong>{detail.creator || '–'}</strong>
            <small>{t('CREATOR')}</small>
          </span>
        </div>
        <div>
          <span>
            <strong>{detail.createTime ? formatTime(detail.createTime) : '–'}</strong>
            <small>{t('CREATION_TIME')}</small>
          </span>
        </div>
      </Grid>
    </Card>
  );
}
const roles = roleStore('roles');
export function ProjectMembers({ scope }: { scope: ProjectScope }) {
  const permitted = (module: string) =>
    hasPermission({
      cluster: scope.cluster,
      workspace: scope.workspace,
      project: scope.namespace,
      module,
      action: 'view',
    });
  const membersEnabled = permitted('members'),
    rolesEnabled = permitted('roles');
  const members = useQuery(
    ['project-overview-members', scope],
    async () => {
      const { items = [], totalItems } = await request.get<
        never,
        {
          items?: { metadata: { name: string }; status?: { lastLoginTime?: string } }[];
          totalItems?: number;
        }
      >(userStore.getListUrl(scope), {
        params: { limit: 5, sortBy: 'lastLoginTime', ascending: false },
      });
      return {
        total: totalItems ?? items.length,
        data: items.map(item => ({
          name: item.metadata.name,
          lastLoginTime: item.status?.lastLoginTime,
        })),
      };
    },
    { enabled: membersEnabled, retry: false },
  );
  const roleList = useQuery(
    ['project-overview-roles', scope],
    () => roles.fetchList({ ...scope, limit: 1 }),
    { enabled: rolesEnabled, retry: false },
  );
  if (!membersEnabled && !rolesEnabled) return null;
  return (
    <Card data-test="project-members">
      <h4>{t('PROJECT_MEMBERS_AND_ROLES')}</h4>
      <Grid $columns={2}>
        {membersEnabled && (
          <Link to={getProjectResourceHref(scope, 'members')}>
            <Icon name="human" size={32} />
            <div>
              <strong>{members.data?.total ?? '–'}</strong>
              <small>{t('PROJECT_MEMBER_PL')}</small>
            </div>
          </Link>
        )}
        {rolesEnabled && (
          <Link to={getProjectResourceHref(scope, 'roles')}>
            <Icon name="role" size={32} />
            <div>
              <strong>{roleList.data?.total ?? '–'}</strong>
              <small>{t('PROJECT_ROLE_PL')}</small>
            </div>
          </Link>
        )}
      </Grid>
      {membersEnabled && (
        <>
          <h5>{t('RECENT_LOGIN_USERS')}</h5>
          <div>
            {members.data?.data
              ?.filter((u: { lastLoginTime?: string }) => u.lastLoginTime)
              .map((u: { name: string }) => u.name)
              .join('、') || '–'}
          </div>
          <Link
            style={{
              display: 'block',
              textAlign: 'center',
              marginTop: 12,
              background: '#eff4f9',
              borderRadius: 16,
              padding: 6,
            }}
            to={getProjectResourceHref(scope, 'members')}
          >
            {t('VIEW_MORE')}
          </Link>
        </>
      )}
    </Card>
  );
}
