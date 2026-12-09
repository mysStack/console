import React, { useState } from 'react';
import { Modal, notify } from '@kubed/components';
import { useMutation } from 'react-query';
import { Information } from '@kubed/icons';
import styled from 'styled-components';
import { H5, ModalBody } from '../EditDefaultStorageClass/styles';
import { getDisplayName, Icon, invalidateResourceList, secretStore } from '@ks-console/shared';
import type { FormattedSecret } from '@ks-console/shared';

const RegistryModal = styled(Modal)`
  .kubed-modal-footer {
    background-color: #f9fbfd;

    button {
      min-width: 72px;
    }

    button + button {
      margin-left: 12px;
    }
  }
`;

const ConfirmationBody = styled(ModalBody)`
  overflow-wrap: anywhere;
  p {
    color: #4a5974;
    line-height: 1.67;
    margin: 20px 0 0;
  }
`;

const RegistryName = styled.span`
  display: flex;
  align-items: center;
  gap: 12px;
  white-space: nowrap;
`;

const NameText = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
`;

const DefaultBadge = styled.span`
  flex: none;
  padding: 0 4px;
  border-radius: 2px;
  background: #242e42;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
`;

export function registryTitle(record: FormattedSecret) {
  const name = getDisplayName(record);
  if (!secretStore.isDefaultRegistry(record)) return name;
  return (
    <RegistryName>
      <NameText title={name}>{name}</NameText>
      <DefaultBadge>{t('DEFAULT_IMAGE_REGISTRY')}</DefaultBadge>
    </RegistryName>
  );
}

export function registryDefaultAttributes(record: FormattedSecret) {
  if (record?.type !== 'kubernetes.io/dockerconfigjson') return [];
  return [
    {
      label: t('DEFAULT_IMAGE_REGISTRY'),
      value: t(secretStore.isDefaultRegistry(record) ? 'YES' : 'NO'),
    },
  ];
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
      <RegistryModal
        visible
        width={520}
        style={{ maxWidth: 'calc(100vw - 32px)' }}
        header={null}
        closable={false}
        aria-label={t('SET_AS_DEFAULT')}
        confirmLoading={isLoading}
        okText={t('CONFIGURATION_DIALOG_OK')}
        okButtonProps={{ shadow: false }}
        cancelText={t('CANCEL')}
        onCancel={() => {
          if (!isLoading) setTarget(undefined);
        }}
        onOk={() => {
          if (!isLoading) mutate(target);
        }}
      >
        <ConfirmationBody>
          <H5 as="h2" style={{ margin: 0 }}>
            <Information fill="#41b1ea" color="#fff" size={18} />
            &nbsp;&nbsp;{t('SET_AS_DEFAULT')}
          </H5>
          <p>{t('SET_AS_DEFAULT_REGISTRY_DESC')}</p>
        </ConfirmationBody>
      </RegistryModal>
    ),
  };
}
