import React, { useState } from 'react';
import { Modal, Tag, notify } from '@kubed/components';
import { useMutation } from 'react-query';
import { getDisplayName, Icon, invalidateResourceList, secretStore } from '@ks-console/shared';
import type { FormattedSecret } from '@ks-console/shared';

export function registryTitle(record: FormattedSecret) {
  const name = getDisplayName(record);
  return secretStore.isDefaultRegistry(record) ? (
    <>
      {name} <Tag>{t('DEFAULT')}</Tag>
    </>
  ) : (
    name
  );
}

export function useDefaultRegistryAction(cluster: string | undefined, refresh: () => void) {
  const [target, setTarget] = useState<FormattedSecret>();
  const { mutate, isLoading } = useMutation(
    (record: FormattedSecret) =>
      secretStore.selectProjectDefaultRegistry(
        { cluster, namespace: record.namespace },
        { name: record.name, uid: record.uid },
      ),
    {
      onSuccess: confirmed => {
        if (confirmed) notify.success(t('SET_DEFAULT_REGISTRY_SUCCESSFUL'));
        else notify.error(t('REGISTRY_SELECTION_UNCONFIRMED'));
      },
      onSettled: () => {
        setTarget(undefined);
        invalidateResourceList('secrets');
        refresh();
      },
    },
  );
  return {
    action: {
      key: 'defaultRegistry',
      icon: <Icon name="star" />,
      text: t('SET_AS_DEFAULT'),
      action: 'edit',
      show: (record: FormattedSecret) =>
        record.type === 'kubernetes.io/dockerconfigjson' &&
        !record.isFedManaged &&
        !secretStore.isDefaultRegistry(record),
      onClick: setTarget,
    },
    dialog: target && (
      <Modal
        visible
        width={520}
        title={t('SET_AS_DEFAULT')}
        titleIcon={<Icon name="star" />}
        confirmLoading={isLoading}
        okText={t('OK')}
        cancelText={t('CANCEL')}
        onCancel={() => {
          if (!isLoading) setTarget(undefined);
        }}
        onOk={() => {
          if (!isLoading) mutate(target);
        }}
      >
        <p>
          {target.namespace} / <strong>{target.name}</strong>
        </p>
        <p>{t('SET_AS_DEFAULT_REGISTRY_DESC')}</p>
      </Modal>
    ),
  };
}
