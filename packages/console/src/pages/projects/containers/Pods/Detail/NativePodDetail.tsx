/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { createContext, useContext, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from 'react-query';
import { Button, Card, Loading, notify } from '@kubed/components';
import { Docker, Eye, Pod, Storage } from '@kubed/icons';
import styled from 'styled-components';
import {
  ClusterAliasName,
  ContainerItem,
  DeleteConfirmModal,
  DetailPagee,
  EditYamlModal,
  ProjectAliasName,
  formatTime,
  getDisplayName,
  hasPermission,
  podStore,
  request,
  yaml,
} from '@ks-console/shared';
import type { FormattedPodDetail } from '@ks-console/shared';
import { NativeContainerLogModal } from '../../../components/ContainerLogBridge/NativeContainerLogModal';
import { ItemsWrapper } from '../../../components/styles';
import {
  getPodReturnPath,
  getPodVolumeRows,
  matchesPodScope,
  PodDetailPaths,
} from './nativePodModel';

const Content = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const VolumeRow = styled.div`
  padding: 12px;
  border: 1px solid ${({ theme }) => theme.palette.border};
  border-radius: 4px;
  background: #fff;
  margin-bottom: 8px;

  &:last-child {
    margin-bottom: 0;
  }

  .volume-title {
    display: flex;
    align-items: center;
    gap: 12px;
    font-weight: 600;
  }

  .volume-attributes {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    margin-top: 6px;
    margin-left: 52px;
  }

  .volume-mount {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 12px;
    margin-top: 8px;
    padding: 8px 12px;
    border-radius: 4px;
    background: ${({ theme }) => theme.palette.accents_0};
    overflow-wrap: anywhere;
  }

  .volume-mount-container {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .volume-mount-container svg {
    flex-shrink: 0;
  }

  .volume-mount-path {
    flex: 1 1 160px;
    min-width: 0;
  }
`;

interface DetailContext {
  detail: FormattedPodDetail;
  paths: PodDetailPaths;
}

const PodDetailContext = createContext<DetailContext | null>(null);

function PodVolumes({ detail, paths }: DetailContext) {
  const { cluster, namespace, name, uid, containers, initContainers, volumes } = detail;
  const hasClaims = (volumes || []).some(volume => !!volume.persistentVolumeClaim);
  const canViewClaims = hasPermission({
    cluster,
    project: namespace,
    module: 'volumes',
    action: 'view',
  });
  const { data: enriched = [], isFetching } = useQuery(
    ['native-pod-volumes', cluster, namespace, name, uid],
    () => podStore.fetchPodVolumeDetails(detail),
    { enabled: hasClaims && canViewClaims },
  );

  const rows = getPodVolumeRows(volumes, enriched, containers, initContainers);
  return (
    <Card sectionTitle={t('VOLUME_PL')}>
      <ItemsWrapper data-test="native-pod-volumes">
        {rows.length ? (
          rows.map(volume => (
            <VolumeRow
              key={volume.name}
              data-test="native-pod-volume"
              data-volume-name={volume.name}
            >
              <div className="volume-title">
                <Storage size={40} />
                <div>
                  <strong>{volume.name}</strong>
                  <div>
                    {t('VOLUME_TYPE')}: {volume.type}
                  </div>
                </div>
              </div>
              {(volume.claimName || volume.source !== '-') && (
                <div className="volume-attributes">
                  {volume.claimName && canViewClaims ? (
                    <Link to={`${paths.project}/volumes/${volume.claimName}`}>
                      {volume.claimName}
                    </Link>
                  ) : (
                    <span>{volume.source}</span>
                  )}
                  {volume.claimName && (
                    <>
                      <span>
                        {t('CAPACITY')}: {volume.capacity || '-'}
                      </span>
                      <span>
                        {t('STORAGE_CLASS')}: {volume.storageClassName || '-'}
                      </span>
                      <span>
                        {t('ACCESS_MODE_TCAP')}:{' '}
                        {Array.isArray(volume.accessMode)
                          ? volume.accessMode.join(', ')
                          : volume.accessMode || '-'}
                      </span>
                      {isFetching && <span aria-live="polite">{t('LOADING')}</span>}
                    </>
                  )}
                </div>
              )}
              {volume.mounts.map(mount => (
                <div
                  key={`${mount.init}-${mount.container}-${mount.path}`}
                  className="volume-mount"
                  data-test="native-pod-volume-mount"
                >
                  <div className="volume-mount-container">
                    <Docker size={20} />
                    <strong>
                      {mount.container}
                      {mount.init ? ` (${t('INIT_CONTAINER')})` : ''}
                    </strong>
                  </div>
                  <div className="volume-mount-path">
                    {t('MOUNT_PATH')}: {mount.path}
                  </div>
                  <span>{t(mount.readOnly ? 'READ_ONLY' : 'READ_AND_WRITE')}</span>
                </div>
              ))}
            </VolumeRow>
          ))
        ) : (
          <div>{t('NO_DATA')}</div>
        )}
      </ItemsWrapper>
    </Card>
  );
}

export function NativePodResourceStatus() {
  const context = useContext(PodDetailContext);
  const [containerName, setContainerName] = useState<string>();
  if (!context) return null;
  const { detail, paths } = context;
  const { cluster, namespace, name, uid, containers, initContainers, podStatus } = detail;
  const isCreating =
    podStatus.type.toLowerCase() === 'warning' && podStatus.status === 'ContainerCreating';
  const canViewLogs = hasPermission({
    cluster,
    project: namespace,
    module: 'pods',
    action: 'view',
  });
  const renderContainer = (
    container: FormattedPodDetail['containers'][number],
    isInit: boolean,
  ) => (
    <div
      key={`${isInit}-${container.name}`}
      data-test="native-pod-container"
      data-container-name={container.name}
      data-init-container={isInit}
    >
      <ContainerItem
        detail={container}
        prefix={paths.detail}
        cluster={cluster}
        podName={name}
        isInit={isInit}
        isCreating={isCreating}
        hideLog={!canViewLogs}
        onOpenLog={setContainerName}
      />
    </div>
  );

  return (
    <Content data-test="native-pod-detail" data-pod-uid={uid}>
      <Card sectionTitle={t('CONTAINER_PL')}>
        <ItemsWrapper>
          {containers.map(container => renderContainer(container, false))}
          {initContainers.map(container => renderContainer(container, true))}
        </ItemsWrapper>
      </Card>
      <PodVolumes detail={detail} paths={paths} />
      {containerName && (
        <NativeContainerLogModal
          cluster={cluster}
          namespace={namespace}
          podName={name}
          containerName={containerName}
          onCancel={() => setContainerName(undefined)}
        />
      )}
    </Content>
  );
}

function PodDetailContent({ detail, paths }: DetailContext) {
  const { cluster, namespace, name, uid, podStatus, node } = detail;
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [yamlVisible, setYamlVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const backPath = getPodReturnPath(location.state?.podReferrer, paths);
  const deletePod = useMutation(
    () =>
      request.delete(podStore.getPodDetailUrl({ cluster, namespace, name }), {
        data: { apiVersion: 'v1', kind: 'DeleteOptions', preconditions: { uid } },
      }),
    {
      onSuccess: () => {
        notify.success(t('DELETED_SUCCESSFULLY'));
        setDeleteVisible(false);
        queryClient.removeQueries(['native-project-pod', cluster, namespace, name]);
        navigate(paths.list);
      },
    },
  );
  const nodePermission = hasPermission({ cluster, module: 'nodes', action: 'view' });
  const attrs = [
    { label: t('CLUSTER'), value: <ClusterAliasName cluster={cluster} /> },
    { label: t('PROJECT'), value: <ProjectAliasName project={namespace} /> },
    { label: t('APP'), value: detail.app || '-' },
    { label: t('STATUS'), value: t(podStatus.status) },
    { label: t('POD_IP_ADDRESS'), value: detail.podIp || '-' },
    {
      label: t('NODE_NAME'),
      value:
        node && nodePermission ? (
          <Link to={`/clusters/${cluster}/nodes/${node}`}>{node}</Link>
        ) : (
          node || '-'
        ),
    },
    { label: t('NODE_IP_ADDRESS'), value: detail.nodeIp || '-' },
    { label: t('RESTART_PL'), value: podStatus.restarts },
    { label: t('QOS_CLASS'), value: (detail.status as any)?.qosClass || '-' },
    { label: t('CREATION_TIME_TCAP'), value: formatTime(detail.createTime) },
    { label: t('CREATOR'), value: detail.creator || '-' },
  ];
  const tabs = [
    { title: t('RESOURCE_STATUS'), path: paths.status },
    { title: t('SCHEDULING_INFORMATION'), path: `${paths.detail}/schedule` },
    { title: t('METADATA'), path: `${paths.detail}/metadata` },
    {
      title: t('MONITORING'),
      path: `${paths.detail}/monitors`,
      clusterModule: 'whizard-monitoring',
    },
    { title: t('ENVIRONMENT_VARIABLE_PL'), path: `${paths.detail}/env` },
    { title: t('EVENT_PL'), path: `${paths.detail}/events` },
  ];
  const actions = [
    {
      key: 'viewYaml',
      action: 'view',
      text: t('VIEW_YAML'),
      icon: <Eye />,
      onClick: () => setYamlVisible(true),
    },
    {
      key: 'delete',
      action: 'delete',
      render: () => (
        <Button color="error" onClick={() => setDeleteVisible(true)}>
          {t('DELETE')}
        </Button>
      ),
    },
  ];

  return (
    <PodDetailContext.Provider value={{ detail, paths }}>
      <DetailPagee
        tabs={tabs}
        cardProps={{
          module: 'pods',
          authKey: 'pods',
          icon: <Pod size={28} />,
          name: getDisplayName(detail),
          wrapName: true,
          desc: detail.description || '',
          params: { cluster, namespace, name },
          attrs,
          actions,
          breadcrumbs: { label: t(backPath === paths.list ? 'POD_PL' : 'BACK'), url: backPath },
        }}
      />
      {yamlVisible && (
        <EditYamlModal
          visible
          yaml={yaml.getValue(detail._originData)}
          readOnly
          onCancel={() => setYamlVisible(false)}
        />
      )}
      {deleteVisible && (
        <DeleteConfirmModal
          visible
          type="POD"
          resource={name}
          confirmLoading={deletePod.isLoading}
          onOk={() => deletePod.mutate()}
          onCancel={() => setDeleteVisible(false)}
        />
      )}
    </PodDetailContext.Provider>
  );
}

export default function NativePodDetail({ paths }: { paths: PodDetailPaths }) {
  const scope = useParams<'workspace' | 'cluster' | 'namespace' | 'podName'>();
  const { cluster, namespace, podName } = scope;
  const query = useQuery(
    ['native-project-pod', cluster, namespace, podName],
    () => podStore.fetchPodResourceDetail({ cluster, namespace, name: podName }),
    { staleTime: 0, refetchOnMount: 'always' },
  );
  if (query.isError || (query.data && !matchesPodScope(query.data, scope))) {
    return (
      <Card>
        <div data-test="native-pod-error">{t('NO_RESOURCE_FOUND')}</div>
        <Button onClick={() => query.refetch()}>{t('REFRESH')}</Button>
      </Card>
    );
  }
  if (!query.isFetchedAfterMount || !query.data) return <Loading className="page-loading" />;
  return <PodDetailContent key={query.data.uid} detail={query.data} paths={paths} />;
}
