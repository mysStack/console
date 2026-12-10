/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'react-query';
import { Button, Field, Loading, Modal, Select } from '@kubed/components';
import {
  CellPropsColumn,
  getSuitableValue,
  Icon,
  Pagination,
  RankTable,
  request,
} from '@ks-console/shared';
import { getProjectResourceHref, getScopedWorkloadRank, ProjectScope } from './nativeOverviewModel';
import { Card, Filters, Footer, List, Row, Sort, Title } from './projectRankStyles';

const workloads = [
  { value: '', label: 'WORKLOAD_PL' },
  { value: 'deployment', label: 'DEPLOYMENT_PL' },
  { value: 'statefulset', label: 'STATEFULSET_PL' },
  { value: 'daemonset', label: 'DAEMONSET_PL' },
];
const units: Record<string, string> = {
  workload_cpu_usage: 'cpu',
  workload_memory_usage_wo_cache: 'memory',
  workload_net_bytes_transmitted: 'bandwidth',
  workload_net_bytes_received: 'bandwidth',
};
const metricLabels: Record<string, string> = {
  workload_cpu_usage: 'CPU_USAGE',
  workload_memory_usage_wo_cache: 'MEMORY_USAGE',
  workload_net_bytes_transmitted: 'OUTBOUND_TRAFFIC',
  workload_net_bytes_received: 'INBOUND_TRAFFIC',
};
const resources: Record<string, [string, string]> = {
  Deployment: ['deployments', 'backup'],
  StatefulSet: ['statefulsets', 'stateful-set'],
  DaemonSet: ['daemonsets', 'deamon-set'],
  Pod: ['pods', 'pod'],
};

function rankValue(value: number | undefined, metric: string) {
  if (value === undefined) return '–';
  if (metric === 'workload_cpu_usage' && value > 0 && value < 0.001) return '<1 m';
  return getSuitableValue(value, units[metric], '-');
}

export default function ProjectRank({ scope }: { scope: ProjectScope }) {
  const [metric, setMetric] = useState('workload_cpu_usage');
  const [kind, setKind] = useState('');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [expanded, setExpanded] = useState(false);
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const query = useQuery(
    ['nativeProjectOverviewRank', scope, kind, metric, order, page, more],
    () =>
      request.get<never, any>('kapis/monitoring.kubesphere.io/v1beta1/workload_metrics', {
        params: {
          cluster: scope.cluster,
          namespace: scope.namespace,
          namespaces_filter: scope.namespace,
          workload_kind: kind || undefined,
          type: 'rank',
          limit: pageSize,
          page,
          sort_type: order,
          sort_metric: metric,
          metrics_filter: more ? Object.keys(units).join('|') : metric,
        },
        headers: { 'x-ignore-error-notify': 'true' },
      }),
    { retry: false },
  );
  const rows = getScopedWorkloadRank(query.data, metric, scope, order, pageSize, kind);
  function resetPage() {
    setPage(1);
    setExpanded(false);
  }
  function closeMore() {
    setMore(false);
    resetPage();
  }
  const selectors = (
    <Filters>
      <Select
        value={kind || 'all'}
        options={workloads.map(v => ({ value: v.value || 'all', label: t(v.label) }))}
        onChange={v => {
          setKind(v === 'all' ? '' : v);
          resetPage();
        }}
      />
      <Select
        value={metric}
        options={Object.keys(units).map(value => ({
          value,
          label: t('SORT_BY_' + value.toUpperCase()),
        }))}
        onChange={v => {
          setMetric(v);
          setOrder('desc');
          resetPage();
        }}
      />
    </Filters>
  );
  const sort = (
    <Sort>
      {(['desc', 'asc'] as const).map(v => {
        const label = t(v === 'desc' ? 'KUBE_DESCENDING_ORDER' : 'KUBE_ASCENDING_ORDER');
        return (
          <button
            type="button"
            key={v}
            aria-label={label}
            title={label}
            aria-pressed={v === order}
            onClick={() => {
              setOrder(v);
              resetPage();
            }}
          >
            <Icon name={v === 'desc' ? 'sort-descending' : 'sort-ascending'} size={16} />
          </button>
        );
      })}
    </Sort>
  );
  function renderRows() {
    if (query.isLoading) return <Loading />;
    if (query.isError || !rows.length)
      return <p role="status">{t(query.isError ? 'FAILED' : 'NO_DATA')}</p>;
    return rows.slice(0, expanded ? pageSize : 5).map(row => {
      const resource = resources[row.kind];
      const display = rankValue(row.value, metric);
      return (
        <Row key={row.kind + ':' + row.name} data-test="project-rank-row">
          <Icon name={resource?.[1] || 'backup'} size={40} variant="dark" />
          <div>
            {resource ? (
              <Link
                title={row.name}
                to={getProjectResourceHref(scope, resource[0]) + '/' + encodeURIComponent(row.name)}
              >
                {row.name}
              </Link>
            ) : (
              <b>{row.name}</b>
            )}
            <span>{t(row.kind.toUpperCase())}</span>
          </div>
          <strong>{display}</strong>
        </Row>
      );
    });
  }
  const columns: CellPropsColumn[] = [
    {
      field: 'name',
      title: t('RESOURCE_NAME'),
      render: (_value, row) => {
        const resource = resources[row.kind];
        const url =
          resource &&
          getProjectResourceHref(scope, resource[0]) + '/' + encodeURIComponent(row.name);
        return (
          <Field
            avatar={<Icon name={resource?.[1] || 'backup'} size={40} />}
            label={t(row.kind.toUpperCase())}
            value={url ? <Link to={url}>{row.name}</Link> : row.name}
          />
        );
      },
    },
    ...Object.keys(units).map(field => ({
      field,
      title: t(metricLabels[field]),
      render: (value: number | undefined) => rankValue(value, field),
    })),
  ];
  const tableValues = new Map<string, Record<string, number>>();
  if (more) {
    for (const field of Object.keys(units)) {
      for (const item of getScopedWorkloadRank(query.data, field, scope, order, pageSize, kind)) {
        const key = item.kind + ':' + item.name;
        const values = tableValues.get(key) || {};
        values[field] = item.value;
        tableValues.set(key, values);
      }
    }
  }
  const tableRows = more
    ? rows.map(row => ({ ...row, ...tableValues.get(row.kind + ':' + row.name) }))
    : [];
  return (
    <Card data-test="native-overview-rank">
      <Title>
        {t('RESOURCE_USAGE_RANKING')}
        {sort}
      </Title>
      {selectors}
      <List>
        {!more && renderRows()}
        {rows.length > 5 && !more && (
          <Button onClick={() => setExpanded(!expanded)}>{t(expanded ? 'FOLD' : 'UNFOLD')}</Button>
        )}
      </List>
      <Footer>
        <Button
          onClick={() => {
            resetPage();
            setMore(true);
          }}
        >
          {t('VIEW_MORE')}
        </Button>
      </Footer>
      {more && (
        <Modal
          visible
          title={t('RESOURCE_USAGE_RANKING')}
          footer={null}
          onCancel={closeMore}
          width="100vw"
          style={{ maxWidth: '100vw', top: 0, padding: 0 }}
          bodyStyle={{ minHeight: 'calc(100vh - 64px)', backgroundColor: '#eff4f9' }}
        >
          <Card>
            <Title>
              {t('RESOURCE_USAGE_RANKING')}
              {sort}
            </Title>
            {selectors}
            {query.isLoading ? (
              <Loading />
            ) : query.isError ? (
              <p role="status">{t('FAILED')}</p>
            ) : (
              <RankTable columns={columns} data={tableRows} />
            )}
            <Footer>
              <Pagination
                totalCount={Number(query.data?.total_item || 0)}
                page={page - 1}
                pageSize={pageSize}
                showTotal
                onNextPage={() => setPage(page + 1)}
                onPreviousPage={() => setPage(page - 1)}
              />
            </Footer>
          </Card>
        </Modal>
      )}
    </Card>
  );
}
