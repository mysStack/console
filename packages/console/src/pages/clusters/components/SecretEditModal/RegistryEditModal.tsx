import React, { useState } from 'react';
import { Alert, Modal, notify, Select } from '@kubed/components';
import { Pen } from '@kubed/icons';
import { useMutation } from 'react-query';
import { invalidateResourceList, secretStore } from '@ks-console/shared';
import type { FormattedSecret } from '@ks-console/shared';
import RegistryFields from '../../../projects/components/ConfigResourceCreateModal/RegistryFields';
import {
  registryDefault,
  skipCertificate,
  validateData,
} from '../../../projects/components/ConfigResourceCreateModal/model';
import type { Draft } from '../../../projects/components/ConfigResourceCreateModal/model';
import Field from '../SecretSettings/ImagerRegistry/Wrapper';

export default function RegistryEditModal({
  detail,
  cluster,
  onCancel,
  onSaved,
}: {
  detail: FormattedSecret;
  cluster: string;
  onCancel?: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => ({
    ...detail._originData,
    apiVersion: 'v1',
    kind: 'Secret',
    metadata: { name: detail.name, namespace: detail.namespace, annotations: detail.annotations },
  }));
  const error = validateData(draft);
  const { mutate, isLoading } = useMutation(
    async () => {
      const params = { cluster, namespace: detail.namespace, name: detail.name };
      const annotations: Record<string, string> = {};
      const selected = draft.metadata.annotations?.[registryDefault] === 'true';
      const wasSelected = secretStore.isDefaultRegistry(detail);
      const skip = draft.metadata.annotations?.[skipCertificate];
      if (skip !== undefined && skip !== detail.annotations[skipCertificate])
        annotations[skipCertificate] = skip;
      if (wasSelected && !selected) annotations[registryDefault] = 'false';
      const key = '.dockerconfigjson';
      const value = draft.data?.[key];
      const changed = value !== (detail._originData.data as Record<string, string>)?.[key];
      if (changed || Object.keys(annotations).length) {
        await secretStore.patch(params, {
          metadata: { uid: detail.uid, resourceVersion: detail.resourceVersion, annotations },
          ...(changed ? { data: { [key]: value } } : {}),
        });
      }
      if (selected && !wasSelected) return secretStore.selectProjectDefaultRegistry(params, detail);
      return true;
    },
    {
      onSuccess: confirmed => {
        if (confirmed) notify.success(t('UPDATE_SUCCESSFUL'));
        else notify.error(t('REGISTRY_SELECTION_UNCONFIRMED'));
        invalidateResourceList('secrets');
        onSaved();
      },
    },
  );
  return (
    <Modal
      visible
      width={960}
      title={t('EDIT_SETTINGS')}
      titleIcon={<Pen size={20} />}
      onCancel={() => {
        if (!isLoading) onCancel?.();
      }}
      confirmLoading={isLoading}
      okText={t('OK')}
      okButtonProps={{ disabled: !!error }}
      onOk={() => {
        if (!error && !isLoading) mutate();
      }}
    >
      <Field label={t('TYPE')}>
        <Select
          disabled
          value={detail.type}
          options={[{ value: detail.type, label: t('IMAGE_REGISTRY_INFORMATION') }]}
        />
      </Field>
      <RegistryFields draft={draft} cluster={cluster} onChange={setDraft} />
      {error && <Alert type="error">{t(error)}</Alert>}
    </Modal>
  );
}
