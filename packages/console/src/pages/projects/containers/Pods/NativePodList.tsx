/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from 'react-query';
import { Banner, notify } from '@kubed/components';
import {
  Constants,
  DataTable,
  DeleteConfirmModal,
  EditYamlModal,
  Icon,
  PodIndicator,
  StatusReason,
  apis,
  formatTime,
  hasPermission,
  podStore,
  request,
  transformRequestParams,
  useBatchActions,
  useItemActions,
  yaml,
} from '@ks-console/shared';
import type { Column, FormattedPod, OriginalPod, TableRef } from '@ks-console/shared';
import { getProjectResourceHref, type ProjectScope } from '../Overview/nativeOverviewModel';

const phaseLabels = {
  Pending: 'PENDING',
  Running: 'RUNNING',
  Succeeded: 'COMPLETED',
  Failed: 'FAILED',
  Unknown: 'UNKNOWN',
};
const statusLabels: Record<string, string> = {
  running: 'RUNNING',
  completed: 'COMPLETED',
  error: 'FAILED',
  waiting: 'PENDING',
};

const NodeViewContext = React.createContext(false);

function NodeViewProvider({ cluster, children }: React.PropsWithChildren<{ cluster: string }>) {
  const inheritsNodeView = hasPermission({ module: 'clusters', action: 'view' });
  const { data: clusterNodeView, isError: nodePermissionError } = useQuery(
    ['project-pod-node-view', cluster, globals.user.username],
    async () => {
      await apis.fetchRules(
        { cluster, name: globals.user.username },
        { headers: { 'x-ignore-error-notify': 'true' } },
      );
      return hasPermission({ cluster, module: 'nodes', action: 'view' });
    },
    { enabled: !inheritsNodeView, retry: false },
  );
  const canViewNode = inheritsNodeView || (!nodePermissionError && clusterNodeView === true);
  return <NodeViewContext.Provider value={canViewNode}>{children}</NodeViewContext.Provider>;
}

function PodNode({ cluster, pod }: { cluster: string; pod: FormattedPod }) {
  const canViewNode = React.useContext(NodeViewContext);
  if (!pod.node) return <>-</>;
  const label = t('NODE_IP', { node: pod.node, ip: pod.nodeIp });
  return canViewNode ? (
    <Link to={`/clusters/${cluster}/nodes/${pod.node}`}>{label}</Link>
  ) : (
    <>{label}</>
  );
}

export default function NativePodList({ scope }: { scope: ProjectScope }) {
  const { workspace, cluster, namespace } = scope;
  const listPath = getProjectResourceHref(scope, 'pods');
  const table = useRef<TableRef<FormattedPod>>();
  const [yamlPod, setYamlPod] = useState<FormattedPod>();
  const [pendingDelete, setPendingDelete] = useState<FormattedPod[]>([]);
  const canSelect = (pod?: Partial<Pick<FormattedPod, 'namespace' | 'uid' | 'isFedManaged'>>) =>
    pod?.namespace === namespace &&
    typeof pod.uid === 'string' &&
    pod.uid.length > 0 &&
    !pod.isFedManaged;
  const deletion = useMutation(
    async (pods: FormattedPod[]) => {
      const results = await Promise.allSettled(
        pods.map(pod =>
          request.delete(podStore.getPodDetailUrl({ cluster, namespace, name: pod.name }), {
            data: { apiVersion: 'v1', kind: 'DeleteOptions', preconditions: { uid: pod.uid } },
          }),
        ),
      );
      return pods.filter((_, index) => results[index].status === 'rejected');
    },
    {
      onSuccess: failed => {
        setPendingDelete(failed);
        table.current?.refetch();
        if (!failed.length) notify.success(t('DELETED_SUCCESSFULLY'));
      },
    },
  );

  const itemActions = useItemActions<FormattedPod>({
    authKey: 'pods',
    params: scope,
    actions: [
      {
        key: 'yaml',
        action: 'view',
        icon: <Icon name="eye" />,
        text: t('VIEW_YAML'),
        onClick: (_, pod) => setYamlPod(pod),
      },
      {
        key: 'delete',
        action: 'delete',
        icon: <Icon name="trash" />,
        text: t('DELETE'),
        show: canSelect,
        onClick: (_, pod) => setPendingDelete([pod]),
      },
    ],
  });
  const batchActions = useBatchActions({
    authKey: 'pods',
    params: scope,
    actions: [
      {
        key: 'delete',
        action: 'delete',
        text: t('DELETE'),
        props: { color: 'error' },
        onClick: () =>
          setPendingDelete((table.current?.getSelectedFlatRows() || []).filter(canSelect)),
      },
    ],
  });

  const columns: Column<FormattedPod>[] = [
    {
      field: 'name',
      title: t('NAME'),
      sortable: true,
      searchable: true,
      render: (_, pod) => {
        const { type, status } = pod.podStatus;
        const description =
          type === 'running' || type === 'completed' ? (
            t(statusLabels[type])
          ) : (
            <StatusReason type="pod" status={type} reason={status} data={pod} hasTip />
          );
        return (
          <PodIndicator
            module="pods"
            cluster={cluster}
            record={pod}
            description={description}
            nameLink={
              <Link
                to={listPath + '/' + encodeURIComponent(pod.name)}
                state={{ podReferrer: listPath }}
                onClick={() => {
                  window.localStorage.setItem(
                    'pod-detail-referrer',
                    listPath + window.location.search,
                  );
                }}
              >
                {pod.name}
              </Link>
            }
          />
        );
      },
    },
    {
      field: 'status',
      title: t('STATUS'),
      canHide: true,
      filterOptions: Object.entries(phaseLabels).map(([key, label]) => ({ key, label: t(label) })),
      render: (_, pod) => t(statusLabels[pod.podStatus.type] || 'UNKNOWN'),
    },
    {
      field: 'node',
      title: t('NODE'),
      width: '18%',
      canHide: true,
      render: (_, pod) => <PodNode cluster={cluster} pod={pod} />,
    },
    {
      field: 'podIp',
      title: t('POD_IP_ADDRESS'),
      canHide: true,
      render: (_, pod) => pod.podIp || '-',
    },
    {
      field: 'app',
      title: t('APP'),
      canHide: true,
      searchable: true,
      render: (_, pod) => pod.app || '-',
    },
    {
      field: 'startTime',
      title: t('UPDATE_TIME_TCAP'),
      sortable: true,
      canHide: true,
      width: 150,
      render: (_, pod) => (pod.startTime ? formatTime(pod.startTime) : '-'),
    },
    {
      field: 'more',
      title: '',
      canHide: false,
      width: 58,
      render: (_, pod) => itemActions('', pod),
    },
  ];

  return (
    <section data-test="native-project-pod-list">
      <Banner
        className="mb12"
        icon={<Icon name="pod" size={40} />}
        title={t('POD_PL')}
        description={t('POD_DESC')}
      />
      <NodeViewProvider cluster={cluster}>
        <DataTable
          ref={table}
          rowKey="uid"
          enableQueryString="replace"
          tableName={`${workspace}.${cluster}.${namespace}.pods:table:list`}
          columns={columns}
          placeholder={t('SEARCH')}
          url={podStore.getListUrl({ cluster, namespace })}
          initialState={{ sortBy: [{ id: Constants.LIST_DEFAULT_ORDER.pods, desc: true }] }}
          transformRequestParams={state => podStore.getFilterParams(transformRequestParams(state))}
          format={item => podStore.formatPod(item as OriginalPod)}
          watchOptions={{
            enabled: true,
            module: 'pods',
            url: podStore.getWatchListUrl({ cluster, namespace }),
          }}
          disableRowSelect={pod => !canSelect(pod)}
          batchActions={batchActions()}
        />
      </NodeViewProvider>
      {yamlPod && (
        <EditYamlModal
          visible
          readOnly
          yaml={yaml.getValue(yamlPod._originData)}
          onCancel={() => setYamlPod(undefined)}
        />
      )}
      {pendingDelete.length > 0 && (
        <DeleteConfirmModal
          visible
          type="POD"
          resource={pendingDelete.map(pod => pod.name)}
          confirmLoading={deletion.isLoading}
          onCancel={() => setPendingDelete([])}
          onOk={() => {
            if (
              !deletion.isLoading &&
              hasPermission({ cluster, project: namespace, module: 'pods', action: 'delete' }) &&
              pendingDelete.every(canSelect)
            ) {
              deletion.mutate(pendingDelete);
            }
          }}
        />
      )}
    </section>
  );
}
