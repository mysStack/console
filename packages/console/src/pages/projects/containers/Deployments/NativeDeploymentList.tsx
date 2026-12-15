/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { useRef, useState } from 'react';
import { useQueryClient } from 'react-query';
import { useParams, Link } from 'react-router-dom';

import { Field, notify } from '@kubed/components';
import {
  DataTable,
  Column,
  Constants,
  transformRequestParams,
  useTableActions,
  Icon,
  EditBaseInfoModal,
  EditYamlModal,
  RecreateModal,
  DeleteConfirmModal,
  StopModal,
  getDisplayName,
  hasPermission,
  getWorkloadStatus,
  StatusReason,
  useBatchActions,
  useItemActions,
  formatTime,
  yaml,
  TableRef,
  OriginData,
  useV3action,
} from '@ks-console/shared';
import { workloadStore } from '@ks-console/shared';
import WorkloadStatus from '../../../../components/WorkloadStatus';
import WorkloadBanner from '../../../clusters/components/WorkloadBanner';
import WorkLoadAvatar from '../../../clusters/components/workloadAvatar';
import {
  getNativeDeploymentPaths,
  parseScopedDeploymentYaml,
  getDeploymentListRequestParams,
  isSameDeploymentPage,
} from './nativeDeploymentModel';

// types
import { FormattedWorkload } from '@ks-console/shared';
import { EditYamlConfig, ModalBaseConfig, BatchOptConfig } from '../../../clusters/types/workload';
// stores
const WORKLOAD_TYPE = 'DEPLOYMENT';
const {
  mapper,
  getResourceUrl,
  getDocsUrl,
  getWatchListUrl,
  useUpdateDeploymentMutation,
  useDeleteDeploymentMutation,
  useBatchDeleteWorkloadMutation,
  useBatchStopDeploymentMutation,
} = workloadStore('deployments');

const Deployment = () => {
  const module = 'deployments';
  const authKey = module;

  const tableRef = useRef<TableRef<FormattedWorkload>>();
  const createAction = useV3action();
  const queryClient = useQueryClient();

  // for table batch action
  const [batchDeleteConfig, setBatchDeleteConfig] = useState<BatchOptConfig<FormattedWorkload>>();
  const [batchStopConfig, setBatchStopConfig] = useState<BatchOptConfig<FormattedWorkload>>();

  // for table item's action
  const [baseConfig, setBaseConfig] = useState<ModalBaseConfig<FormattedWorkload>>();
  const [deleteConfig, setDeleteConfig] = useState<ModalBaseConfig<FormattedWorkload>>();
  const [recreateConfig, setRecreateConfig] = useState<ModalBaseConfig<FormattedWorkload>>();
  const [editYamlConfig, setEditYamlConfig] = useState<EditYamlConfig<FormattedWorkload>>({
    editResource: null,
    visible: false,
    yaml: '',
    readOnly: false,
  });

  const { mutate: mutateBatchDelete, isLoading: batchDeleteIsLoading } =
    useBatchDeleteWorkloadMutation({
      onSuccess: () => {
        tableRef.current?.refetch();
        notify.success(t('DELETED_SUCCESSFULLY'));
        setBatchDeleteConfig({
          visible: false,
          source: null,
        });
      },
    });
  const { mutate: mutateBatchStop, isLoading: stopIsLoading } = useBatchStopDeploymentMutation({
    onSuccess: () => {
      tableRef.current?.refetch();
      notify.success(t('STOP_SUCCESS_DESC'));
      setBatchStopConfig({
        visible: false,
        source: null,
      });
    },
  });

  const { mutate: mutateEditBaseInfo, isLoading: baseInfoIsLoading } = useUpdateDeploymentMutation({
    onSuccess: () => {
      tableRef.current?.refetch();
      notify.success(t('UPDATE_SUCCESSFUL'));
      setBaseConfig({
        visible: false,
        source: null,
      });
    },
  });

  const { mutate: mutateRecreateOpt, isLoading: recreateIsLoading } = useUpdateDeploymentMutation({
    onSuccess: () => {
      tableRef.current?.refetch();
      notify.success(t('RECREATE_SUCCESS_DESC'));
      setRecreateConfig({
        visible: false,
        source: null,
      });
    },
  });

  const { mutate: mutateUpdateYamlOpt, isLoading: yamlIsLoading } = useUpdateDeploymentMutation({
    onSuccess: () => {
      tableRef.current?.refetch();
      notify.success(t('UPDATE_SUCCESSFUL'));
      setEditYamlConfig({
        visible: false,
        yaml: '',
        readOnly: false,
        editResource: null,
      });
    },
  });

  const { mutate: mutateDeleteOpt, isLoading: deleteIsLoading } = useDeleteDeploymentMutation({
    onSuccess: () => {
      tableRef.current?.refetch();
      notify.success(t('DELETED_SUCCESSFULLY'));
      setDeleteConfig({
        visible: false,
        source: null,
      });
    },
  });

  // page params
  const params: Record<string, any> = useParams();
  const { cluster, workspace, namespace = '' } = params;
  const paths = getNativeDeploymentPaths({ workspace, cluster, namespace });
  const projectPrefix = paths?.list.replace(/\/deployments$/, '') || '';
  const projectDetail = queryClient.getQueryData([
    'project',
    'detail',
    cluster,
    namespace,
    workspace,
  ]);

  // Table actions
  const renderTableAction = useTableActions({
    authKey,
    params,
    actions: [
      {
        key: 'create',
        text: t('CREATE'),
        action: 'create',
        props: {
          color: 'secondary',
          shadow: true,
        },
        onClick: () =>
          createAction.open({
            action: 'workload.create',
            v3Module: 'workload',
            v3StoreParams: module,
            module,
            cluster,
            namespace,
            projectDetail,
            supportGpuSelect: true,
            success: () => tableRef.current?.refetch(),
          }),
      },
    ],
  });
  const renderBatchActions = useBatchActions({
    authKey,
    params,
    actions: [
      {
        key: 'delete',
        text: t('DELETE'),
        action: 'delete',
        onClick: () => {
          const selectedRows = tableRef.current?.getSelectedFlatRows() as FormattedWorkload[];
          setBatchDeleteConfig({
            visible: true,
            source: selectedRows,
          });
        },
        props: {
          color: 'error',
        },
      },
      {
        key: 'stop',
        text: t('STOP'),
        action: 'edit',
        onClick: () => {
          const selectedRows = tableRef.current?.getSelectedFlatRows() as FormattedWorkload[];
          setBatchStopConfig({
            visible: true,
            source: selectedRows,
          });
        },
      },
    ],
  });
  const renderItemActions = useItemActions({
    authKey,
    params,
    actions: [
      {
        key: 'edit',
        icon: <Icon name="pen" />,
        text: t('EDIT_INFORMATION'),
        action: 'edit',
        show: record => !record.isFedManaged,
        onClick: (_, record) => {
          setBaseConfig({
            visible: true,
            source: record as FormattedWorkload,
          });
        },
      },
      {
        key: 'editYaml',
        icon: <Icon name="pen" />,
        text: t('EDIT_YAML'),
        action: 'edit',
        show: record => !record.isFedManaged,
        onClick: (_, workload) => {
          setEditYamlConfig({
            editResource: workload as FormattedWorkload,
            yaml: yaml.getValue(workload._originData),
            visible: true,
            readOnly: false,
          });
        },
      },
      {
        key: 'redeploy',
        icon: <Icon name="restart" />,
        text: t('RECREATE'),
        action: 'edit',
        show: record => !record.isFedManaged,
        onClick: (e, record) => {
          setRecreateConfig({
            visible: true,
            source: record as FormattedWorkload,
          });
        },
      },
      {
        key: 'delete',
        icon: <Icon name="trash" />,
        text: t('DELETE'),
        action: 'delete',
        show: record => !record.isFedManaged,
        onClick: (_, record) => {
          setDeleteConfig({
            visible: true,
            source: record as FormattedWorkload,
          });
        },
      },
    ],
  });

  // table columns
  const getItemDesc = (record: any) => {
    const asRecord = record as FormattedWorkload;
    const { status, reason } = getWorkloadStatus(asRecord, module);

    return reason !== '' ? (
      <StatusReason status={status} reason={t(reason)} data={record} hasTip />
    ) : (
      record.description || '-'
    );
  };
  const columns: Column[] = [
    {
      title: t('NAME'),
      field: 'name',
      searchable: true,
      sortable: true,
      render: (value, record) => (
        <Field
          avatar={WorkLoadAvatar(record, WORKLOAD_TYPE)}
          value={
            <Link
              to={`${projectPrefix}/deployments/${encodeURIComponent(record.name)}`}
              state={{ deploymentReferrer: paths?.list + window.location.search }}
            >
              {getDisplayName(record)}
            </Link>
          }
          label={getItemDesc(record)}
        />
      ),
    },
    {
      title: t('STATUS'),
      field: 'status',
      canHide: true,
      width: '22%',
      filterOptions: [
        { label: t('RUNNING'), key: 'running' },
        { label: t('UPDATING'), key: 'updating' },
        { label: t('STOPPED'), key: 'stopped' },
      ],
      render: (status, record) => <WorkloadStatus record={record} module={module} />,
    },
    {
      title: t('APP'),
      field: 'app',
      width: '22%',
      canHide: true,
      searchable: true,
      render: app => app || '-',
    },
    {
      title: t('UPDATE_TIME_TCAP'),
      field: 'updateTime',
      width: 152,
      canHide: true,
      sortable: true,
      render: updateTime => <span>{formatTime(updateTime)}</span>,
    },
    {
      title: '',
      field: 'more',
      canHide: false,
      sortable: false,
      width: 58,
      render: (value, row) => renderItemActions(value, row),
    },
  ];

  const canBatch = ['edit', 'delete'].some(action =>
    hasPermission({ workspace, cluster, project: namespace, module, action }),
  );
  const disableRowSelect = (row: any) =>
    !canBatch || row.isFedManaged || row.namespace !== namespace;

  // table batch event
  const handleBatchStop = () => {
    mutateBatchStop({
      data: batchStopConfig?.source as Record<string, any>[],
    });
  };
  const handleCancelBatchStop = () => {
    setBatchStopConfig({
      visible: false,
      source: null,
    });
  };
  const handleBatchDelete = () => {
    mutateBatchDelete({
      data: batchDeleteConfig?.source as Record<string, any>[],
    });
  };
  const handleCancelBatchDelete = () => {
    setBatchDeleteConfig({
      visible: false,
      source: null,
    });
  };

  // handle update yaml event
  const handleUpdateYaml = (value: string) => {
    try {
      mutateUpdateYamlOpt(
        {
          params: {
            cluster,
            name: editYamlConfig.editResource?.name,
            namespace: editYamlConfig.editResource?.namespace,
          },
          data: parseScopedDeploymentYaml(value, {
            namespace,
            name: editYamlConfig.editResource?.name,
          }),
        },
        {
          onError: () => {
            notify.error(t('WORKLOAD_SETTINGS_SAVE_FAILED'));
          },
        },
      );
    } catch (error) {
      notify.error(t('WORKLOAD_SETTINGS_SAVE_FAILED'));
    }
  };
  const handleRecreateCancel = () => {
    setRecreateConfig({
      visible: false,
      source: null,
    });
  };
  const handleRecreate = () => {
    mutateRecreateOpt({
      params: {
        cluster,
        namespace: recreateConfig?.source?.namespace,
        name: recreateConfig?.source?.name,
      },
      data: {
        spec: {
          template: {
            metadata: {
              annotations: {
                'kubesphere.io/restartedAt': new Date(),
              },
            },
          },
        },
      },
    });
  };
  const handleCancelDelete = () => {
    setDeleteConfig({
      visible: false,
      source: null,
    });
  };
  const handleDelete = () => {
    mutateDeleteOpt({
      cluster,
      name: deleteConfig?.source?.name,
      namespace: deleteConfig?.source?.namespace,
      annotations: deleteConfig?.source?.annotations,
    });
  };
  const handleEditBaseInfo = (value: OriginData<Record<string, any>>) => {
    mutateEditBaseInfo({
      params: {
        cluster,
        name: baseConfig?.source?.name,
        namespace: baseConfig?.source?.namespace,
      },
      data: value,
    });
  };
  const url = getResourceUrl({ cluster, namespace });
  return (
    <>
      <span hidden data-test="native-deployment-list" data-project={namespace} />
      <WorkloadBanner module={module} docsUrl={getDocsUrl()} />
      <DataTable
        ref={tableRef}
        tableName={`${workspace}.${cluster}.${namespace}.deployments:table:list`}
        rowKey="uid"
        enableQueryString="replace"
        placeholder={t('SEARCH')}
        url={url}
        initialState={{ sortBy: [{ id: Constants.LIST_DEFAULT_ORDER[module], desc: true }] }}
        transformRequestParams={params =>
          getDeploymentListRequestParams(transformRequestParams(params))
        }
        isServerDataEqual={isSameDeploymentPage}
        columns={columns}
        parameters={{}}
        useStorageState={false}
        watchOptions={{
          enabled: true,
          module,
          url: getWatchListUrl(params),
          retainConnection: paths
            ? {
                key: paths.list,
                canRetain: () => window.location.pathname.startsWith(paths.list + '/'),
              }
            : undefined,
        }}
        format={data => ({ ...mapper(data), cluster })}
        batchActions={renderBatchActions()}
        disableRowSelect={disableRowSelect}
        toolbarRight={renderTableAction()}
      />
      {createAction.render()}
      {batchStopConfig?.visible && (
        <StopModal
          isSubmitting={stopIsLoading}
          visible={batchStopConfig.visible}
          resource={batchStopConfig.source?.map(item => item.name).join(',')}
          type={WORKLOAD_TYPE}
          onOk={handleBatchStop}
          onCancel={handleCancelBatchStop}
        />
      )}
      {batchDeleteConfig?.visible && (
        <DeleteConfirmModal
          visible={batchDeleteConfig?.visible}
          type={WORKLOAD_TYPE}
          resource={batchDeleteConfig.source?.map(item => item.name)}
          confirmLoading={batchDeleteIsLoading}
          onOk={handleBatchDelete}
          onCancel={handleCancelBatchDelete}
        ></DeleteConfirmModal>
      )}
      {baseConfig?.visible && (
        <EditBaseInfoModal
          visible={baseConfig.visible}
          initialValues={baseConfig.source!._originData}
          onCancel={() =>
            setBaseConfig({
              ...baseConfig,
              visible: false,
            })
          }
          onOk={handleEditBaseInfo}
          confirmLoading={baseInfoIsLoading}
        />
      )}
      {editYamlConfig.visible && (
        <EditYamlModal
          visible={editYamlConfig.visible}
          yaml={editYamlConfig.yaml}
          readOnly={editYamlConfig.readOnly}
          confirmLoading={yamlIsLoading}
          onCancel={() =>
            setEditYamlConfig({
              ...editYamlConfig,
              visible: false,
            })
          }
          onOk={handleUpdateYaml}
        />
      )}
      {recreateConfig?.visible && (
        <RecreateModal
          visible={recreateConfig?.visible}
          name={recreateConfig.source!.name}
          type={WORKLOAD_TYPE}
          confirmLoading={recreateIsLoading}
          onOk={handleRecreate}
          onCancel={handleRecreateCancel}
        />
      )}
      {deleteConfig?.visible && (
        <DeleteConfirmModal
          visible={deleteConfig?.visible}
          type={WORKLOAD_TYPE}
          resource={deleteConfig.source?.name}
          confirmLoading={deleteIsLoading}
          onOk={handleDelete}
          onCancel={handleCancelDelete}
        ></DeleteConfirmModal>
      )}
    </>
  );
};

export default Deployment;
