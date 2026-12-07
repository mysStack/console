import React, { useEffect, useState } from 'react';
import { useQuery } from 'react-query';
import { Button } from '@kubed/components';
import styled from 'styled-components';
import {
  MonitorController,
  MonitorControllerModal,
  SimpleArea,
  getAreaChartOps,
  getSuitableValue,
  monitorStore,
  request,
} from '@ks-console/shared';
import {
  DeploymentMonitorScope,
  getDeploymentMetricSeries,
  getDeploymentRankParams,
  getDeploymentRankRows,
  getDeploymentSeriesParams,
  MetricSeries,
} from './nativeMonitorModel';

const endpoint = 'kapis/monitoring.kubesphere.io/v1beta1/pod_metrics';
const metrics = [
  { metric: 'pod_cpu_usage', title: 'CPU_USAGE', type: 'cpu', unitType: 'cpu' },
  {
    metric: 'pod_memory_usage_wo_cache',
    title: 'MEMORY_USAGE',
    type: 'memory',
    unitType: 'memory',
  },
  {
    metric: 'pod_net_bytes_transmitted',
    title: 'OUTBOUND_TRAFFIC',
    type: 'bandwidth',
    unitType: 'bandwidth',
  },
  {
    metric: 'pod_net_bytes_received',
    title: 'INBOUND_TRAFFIC',
    type: 'bandwidth',
    unitType: 'bandwidth',
  },
] as const;
type MetricConfig = (typeof metrics)[number];
type MonitorRequest = { params: Record<string, any>; revision: number };
const Chart = styled(SimpleArea).attrs({ theme: 'light', legendAlign: 'left' })``;
const ChartBlock = styled.div`
  position: relative;
  margin-bottom: 12px;
  .view-replicas {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 4px;
  }
`;
const ReplicaLayout = styled.div`
  display: grid;
  grid-template-columns: minmax(220px, 1fr) minmax(0, 2.5fr);
  gap: 16px;
  .replica-list {
    background: #f6f8fa;
    padding: 12px;
    border: 1px solid #ccd3db;
    border-radius: 4px;
    max-height: 65vh;
    overflow: auto;
  }
  .replica-row {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 8px 0;
    border-bottom: 1px solid #e3e9f0;
  }
  .replica-row span {
    flex: 1;
    overflow-wrap: anywhere;
  }
  .replica-footer {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-top: 12px;
  }
  @media (max-width: 800px) {
    grid-template-columns: 1fr;
  }
`;

const getRank = async (scope: DeploymentMonitorScope, metric: string, page = 1, limit = 5) => {
  const body: any = await request.get(endpoint, {
    params: getDeploymentRankParams(scope, metric, limit, page),
    headers: { 'x-ignore-error-notify': 'true' },
  });
  return {
    rows: getDeploymentRankRows(body, metric, scope),
    total: Number(body?.total_item || 0),
  };
};

const getSeries = async (
  scope: DeploymentMonitorScope,
  pods: string[],
  names: string[],
  range: Record<string, any>,
) => {
  const params = getDeploymentSeriesParams(scope, pods, names, monitorStore.getParams(range));
  if (!params) return {};
  const body: any = await request.get(endpoint, {
    params,
    headers: { 'x-ignore-error-notify': 'true' },
  });
  return Object.fromEntries(
    names.map(name => [name, getDeploymentMetricSeries(body, name, scope, pods)]),
  );
};

function ScopedChart({ config, series }: { config: MetricConfig; series: MetricSeries[] }) {
  const legend = series.map(item => String(item.metric?.pod));
  if (!legend.length) return null;
  const options = getAreaChartOps({
    type: config.type,
    title: config.title,
    unitType: config.unitType,
    legend,
    // getAreaChartOps has a historical tuple type for values; its runtime
    // expects an array of timestamp/value tuples per series.
    data: series.map(item => ({ values: item.values || [] })) as unknown as Parameters<
      typeof getAreaChartOps
    >[0]['data'],
  });
  if (!options.data.length) return null;
  return (
    <Chart
      {...options}
      categories={legend}
      showLegend
      height={228 + Math.max(Math.floor(legend.length / 5 - 1) * 20, 0)}
    />
  );
}

function AllReplicas({
  scope,
  config,
  onClose,
}: {
  scope: DeploymentMonitorScope;
  config: MetricConfig;
  onClose: () => void;
}) {
  const [requestState, setRequestState] = useState<MonitorRequest>();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>();
  const rank = useQuery(
    ['native-deployment-monitor-all-rank', scope, config.metric, page, requestState?.revision],
    () => getRank(scope, config.metric, page, 20),
    { enabled: !!requestState, retry: false, keepPreviousData: true, cacheTime: 0 },
  );
  useEffect(() => {
    if (rank.isSuccess && selected === undefined)
      setSelected(rank.data.rows.slice(0, 5).map(row => row.pod));
  }, [rank.isSuccess, rank.data, selected]);
  const series = useQuery(
    ['native-deployment-monitor-all-series', scope, config.metric, selected, requestState],
    () => getSeries(scope, selected || [], [config.metric], requestState!.params),
    { enabled: !!requestState && !!selected?.length, retry: false, cacheTime: 0 },
  );
  const data = selected?.length ? series.data?.[config.metric] || [] : [];
  const toggle = (pod: string) =>
    setSelected(current => {
      const values = current || [];
      return values.includes(pod) ? values.filter(name => name !== pod) : [...values, pod];
    });
  return (
    <MonitorControllerModal
      visible
      title={t(config.title)}
      onCancel={onClose}
      loading={rank.isFetching || series.isFetching}
      onFetch={params =>
        setRequestState(previous => ({ params, revision: (previous?.revision || 0) + 1 }))
      }
      times={50}
      step="5m"
    >
      <ReplicaLayout data-test="native-monitor-all-replicas">
        <div className="replica-list">
          <strong>{t('POD_PL')}</strong>
          {rank.isError && <p role="alert">{t('FAILED')}</p>}
          {(rank.data?.rows || []).map(row => (
            <label key={row.pod} className="replica-row">
              <input
                type="checkbox"
                checked={selected?.includes(row.pod) || false}
                onChange={() => toggle(row.pod)}
              />
              <span>{row.pod}</span>
              <strong>{getSuitableValue(row.value, config.unitType, '-')}</strong>
            </label>
          ))}
          <div className="replica-footer">
            <Button
              disabled={page <= 1 || rank.isFetching}
              onClick={() => setPage(value => value - 1)}
            >
              ‹
            </Button>
            <span>{page}</span>
            <Button
              disabled={
                rank.isFetching ||
                (rank.data?.total
                  ? page * 20 >= rank.data.total
                  : (rank.data?.rows.length || 0) < 20)
              }
              onClick={() => setPage(value => value + 1)}
            >
              ›
            </Button>
          </div>
        </div>
        <div>
          {series.isError && <p role="alert">{t('FAILED')}</p>}
          {data.length > 0 ? (
            data.map(item => (
              <ChartBlock key={String(item.metric?.pod)}>
                <ScopedChart config={config} series={[item]} />
              </ChartBlock>
            ))
          ) : (
            <p>{t('NO_MONITORING_DATA')}</p>
          )}
        </div>
      </ReplicaLayout>
    </MonitorControllerModal>
  );
}

export default function NativeDeploymentMonitoring({
  scope,
  createTime,
  replicas,
}: {
  scope: DeploymentMonitorScope;
  createTime?: string;
  replicas: number;
}) {
  const [requestState, setRequestState] = useState<MonitorRequest>();
  const [all, setAll] = useState<MetricConfig>();
  const query = useQuery(
    ['native-deployment-monitor', scope, requestState],
    async () => {
      const rank = await getRank(scope, metrics[0].metric);
      const names = rank.rows.map(row => row.pod);
      const series = await getSeries(
        scope,
        names,
        metrics.map(metric => metric.metric),
        requestState!.params,
      );
      return { rank, series };
    },
    { enabled: !!requestState, retry: false, cacheTime: 0 },
  );
  const more = Math.max(replicas, query.data?.rank.total || 0) > 5;
  const charts = metrics.map(config => {
    const series = query.data?.series?.[config.metric] || [];
    return series.length ? (
      <ChartBlock key={config.metric} data-test="native-deployment-monitor-chart">
        {more && (
          <div className="view-replicas">
            <Button onClick={() => setAll(config)}>{t('VIEW_ALL_REPLICAS')}</Button>
          </div>
        )}
        <ScopedChart config={config} series={series} />
      </ChartBlock>
    ) : null;
  });
  return (
    <div data-test="native-deployment-monitor">
      <MonitorController
        createTime={createTime}
        loading={query.isFetching || !requestState}
        onFetch={params =>
          setRequestState(previous => ({ params, revision: (previous?.revision || 0) + 1 }))
        }
        isEmpty={!query.isError && !more && !charts.some(Boolean)}
      >
        {query.isError && <p role="alert">{t('FAILED')}</p>}
        {more && <p role="status">{t('MONITORING_ALERT_DESC')}</p>}
        {charts}
        {more && !charts.some(Boolean) && (
          <Button onClick={() => setAll(metrics[0])}>{t('VIEW_ALL_REPLICAS')}</Button>
        )}
      </MonitorController>
      {all && <AllReplicas scope={scope} config={all} onClose={() => setAll(undefined)} />}
    </div>
  );
}
