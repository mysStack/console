/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { useRef } from 'react';
import { merge, omit } from 'lodash';
import { notify } from '@kubed/components';
import { useDisclosure } from '@kubed/hooks';
import { useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';

import {
  Icon,
  formatTime,
  DetailPage,
  DetailPageRef,
  secretStore,
  useCommonActions,
  invalidateResourceList,
} from '@ks-console/shared';
import type { FormattedSecret } from '@ks-console/shared';

import { SECRET_TYPES } from '../../../../clusters/containers/Configuration/Secrets/constants';
import SecretSettingEditModal from '../../../../clusters/components/SecretEditModal';

import {
  registryDefaultAttributes,
  useDefaultRegistryAction,
} from '../../../../../components/DefaultRegistry';

export default function SecretDetail(): JSX.Element {
  const { module } = secretStore;
  const { workspace, cluster, namespace, name } = useParams<
    'workspace' | 'cluster' | 'namespace' | 'name'
  >();
  const secretSettingEditModal = useDisclosure();
  const ref = useRef<DetailPageRef<FormattedSecret>>(null);
  const defaultRegistry = useDefaultRegistryAction(cluster, () => ref.current?.refetch());
  const listPrefix = workspace
    ? `/${workspace}/clusters/${cluster}/projects/${namespace}/secrets`
    : `/clusters/${cluster}/secrets`;
  const tabs = [
    { path: 'detail', title: t('DATA') },
    { path: 'revision-control', title: t('CONFIG_HISTORY_TITLE') },
    { path: 'metadata', title: t('METADATA') },
    { path: 'events', title: t('Events') },
  ];

  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const handleBack = () => {
    if (
      navigationType === 'PUSH' &&
      location.key !== 'default' &&
      location.pathname.endsWith('/detail')
    ) {
      navigate(-1);
      return;
    }
    navigate(listPrefix);
  };

  const { editBaseInfo, editYaml, del } = useCommonActions({
    deleteOkText: t('CONFIGURATION_DIALOG_OK'),
    store: secretStore,
    params: { cluster, name, namespace },
    callback: (action: string) => {
      if (action === 'delete') {
        navigate(listPrefix);
      } else {
        ref.current?.refetch();
      }
    },
  });

  const attrs = (data: FormattedSecret) => [
    ...registryDefaultAttributes(data),
    { label: t('CLUSTER_PL'), value: cluster ? cluster : '' },
    { label: t('PROJECT_PL'), value: data?.namespace },
    { label: t('TYPE'), value: SECRET_TYPES[data?.type] ? t(SECRET_TYPES[data.type]) : data?.type },
    {
      label: t('CREATION_TIME_TCAP'),
      value: data?.createTime ? formatTime(data?.createTime) : '',
    },
    {
      label: t('CREATOR'),
      value: data?.creator || '',
    },
  ];

  const actions = [
    {
      key: 'edit',
      icon: <Icon name="pen" />,
      text: t('EDIT_INFORMATION'),
      action: 'edit',
      show: true,
      onClick: editBaseInfo,
    },
    {
      key: 'editYaml',
      icon: <Icon name="pen" />,
      text: t('EDIT_YAML'),
      action: 'edit',
      show: true,
      onClick: editYaml,
    },
    {
      key: 'editSecret',
      icon: <Icon name="pen" />,
      text: t('EDIT_SETTINGS'),
      action: 'edit',
      onClick: secretSettingEditModal.open,
    },
    defaultRegistry.action,
    {
      key: 'delete',
      icon: <Icon name="trash" />,
      text: t('DELETE'),
      action: 'delete',
      type: 'danger',
      show: true,
      onClick: (record: FormattedSecret) => del({ ...record, type: 'SECRET' }),
    },
  ];

  const { usePutMutation: useSecretPutMutation } = secretStore;
  const { mutate: mutateSecretSettingEdit, isLoading: isEditSecretLoading } = useSecretPutMutation(
    {},
    {
      noGetDetail: true,
      onSuccess: () => {
        secretSettingEditModal.close();
        notify.success(t('UPDATE_SUCCESSFUL'));
        invalidateResourceList('secrets');
        ref.current?.refetch();
      },
    },
  );

  const handleEditSecret = (info: object) => {
    const detailData = ref.current?.detail;
    const data = merge(omit(detailData?._originData, 'data'), info);

    mutateSecretSettingEdit({
      params: {
        cluster,
        name: detailData?.name,
        namespace: detailData?.namespace,
      },
      data,
    });
  };

  return (
    <>
      {defaultRegistry.dialog}
      <DetailPage<FormattedSecret>
        ref={ref}
        tabs={tabs}
        authKey={module}
        store={secretStore}
        params={{ cluster, name, namespace }}
        sideProps={{
          actions: (data: FormattedSecret) => (data.isFedManaged ? [] : actions),
          attrs,
          icon: <Icon name="key" size={28} style={{ verticalAlign: 'middle' }} />,
          breadcrumbs: {
            label: t('SECRET_PL'),
            url: listPrefix,
            listName: 'configuration-secret',
            onBack: handleBack,
          },
          description: ref.current?.detail.description,
        }}
      />
      {ref.current?.detail && secretSettingEditModal.isOpen && (
        <SecretSettingEditModal
          visible={true}
          isSubmitting={isEditSecretLoading}
          onOk={handleEditSecret}
          onRegistrySaved={() => {
            secretSettingEditModal.close();
            ref.current?.refetch();
          }}
          onCancel={secretSettingEditModal.close}
          isFederated={false}
          disableSelect={true}
          detail={ref.current.detail}
          cluster={cluster}
        />
      )}
    </>
  );
}
