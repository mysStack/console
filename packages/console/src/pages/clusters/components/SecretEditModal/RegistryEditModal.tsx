import React, { useState } from 'react';
import { Alert, notify, Select } from '@kubed/components';
import { Pen } from '@kubed/icons';
import { useMutation } from 'react-query';
import { invalidateResourceList, secretStore } from '@ks-console/shared';
import type { FormattedSecret } from '@ks-console/shared';
import DataEntries from '../../../projects/components/ConfigResourceCreateModal/DataEntries';
import { RegistryModal, RegistryForm } from './RegistryEditModal.styles';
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
  const [editingData, setEditingData] = useState(false);
  const [registryRevision, setRegistryRevision] = useState(0);
  const error = validateData(draft);
  function updateEntries(data: Record<string, string>) {
    if (draft.data?.['.dockerconfigjson'] !== data['.dockerconfigjson']) {
      setRegistryRevision(revision => revision + 1);
    }
    setDraft(current => ({ ...current, data }));
  }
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
      const original: Record<string, string> = detail._originData.data || {};
      const current = draft.data || {};
      const keys = new Set([...Object.keys(original), ...Object.keys(current)]);
      const data = Object.fromEntries(
        [...keys]
          .filter(key => original[key] !== current[key])
          .map(key => [key, current[key] ?? null]),
      );
      if (Object.keys(data).length || Object.keys(annotations).length) {
        await secretStore.patch(params, {
          metadata: { uid: detail.uid, resourceVersion: detail.resourceVersion, annotations },
          data,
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
    <RegistryModal
      visible
      width={960}
      title={t('EDIT_SETTINGS')}
      titleIcon={<Pen size={20} />}
      onCancel={() => {
        if (!isLoading) onCancel?.();
      }}
      confirmLoading={isLoading}
      okText={t('CONFIGURATION_DIALOG_OK')}
      okButtonProps={{ disabled: !!error || editingData, shadow: false }}
      onOk={() => {
        if (!error && !isLoading && !editingData) mutate();
      }}
    >
      <RegistryForm hidden={editingData}>
        <Field label={t('TYPE')}>
          <Select
            disabled
            className="type-select"
            value={detail.type}
            options={[{ value: detail.type, label: t('IMAGE_REGISTRY_INFORMATION') }]}
          />
        </Field>
        <RegistryFields
          key={registryRevision}
          draft={draft}
          cluster={cluster}
          onChange={setDraft}
        />
      </RegistryForm>
      <DataEntries
        data={draft.data || {}}
        secret
        maskValues
        editing={editingData}
        onEdit={setEditingData}
        onChange={updateEntries}
      />
      {error && !editingData && <Alert type="error">{t(error)}</Alert>}
    </RegistryModal>
  );
}
