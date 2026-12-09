import React, { useState } from 'react';
import { Button, Input, Textarea } from '@kubed/components';
import { safeAtob, safeBtoa } from '@ks-console/shared';
import Field from '../../../clusters/components/SecretSettings/ImagerRegistry/Wrapper';
import DataList from '../../../clusters/components/DataList';

export default function DataEntries({
  data,
  secret,
  onChange,
  reservedKey,
  maskValues,
  editing,
  onEdit,
}: {
  data: Record<string, string>;
  secret: boolean;
  onChange: (data: Record<string, string>) => void;
  reservedKey?: string;
  maskValues?: boolean;
  editing: boolean;
  onEdit: (editing: boolean) => void;
}) {
  const [originalKey, setOriginalKey] = useState<string>();
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  function edit(name?: string) {
    setOriginalKey(name);
    setKey(name || '');
    const saved = name === undefined ? '' : data[name];
    setValue(secret ? safeAtob(saved) : saved);
    setError('');
    onEdit(true);
  }
  function save() {
    if (!/^[\w.\-]{1,253}$/.test(key) || key === '.' || key.startsWith('..')) {
      setError(t('CONFIG_DATA_KEY_RULE'));
      return;
    }
    if (
      key === reservedKey ||
      (originalKey !== key && Object.prototype.hasOwnProperty.call(data, key))
    ) {
      setError(t('KEY_EXIST_DESC'));
      return;
    }
    const next = { ...data };
    if (originalKey !== undefined) delete next[originalKey];
    onChange({ ...next, [key]: secret ? safeBtoa(value) : value });
    onEdit(false);
  }
  if (!editing)
    return (
      <Field label={t('DATA')} required={secret}>
        <DataList
          value={data}
          maskValues={maskValues}
          module={secret ? 'secrets' : 'configmaps'}
          icon={secret ? 'key' : 'hammer'}
          onChange={onChange}
          onEdit={edit}
          onAdd={() => edit()}
        />
      </Field>
    );
  return (
    <>
      <Field label={t('DATA_KEY')}>
        <Input name="key" value={key} onChange={e => setKey(e.target.value)} autoFocus />
      </Field>
      <Field label={t('DATA_VALUE')}>
        <Textarea name="value" rows={4} value={value} onChange={e => setValue(e.target.value)} />
      </Field>
      {error && <div role="alert">{error}</div>}
      <Button onClick={() => onEdit(false)}>{t('CANCEL')}</Button>{' '}
      <Button color="secondary" data-test="confirm-ok" onClick={save}>
        {t('OK')}
      </Button>
    </>
  );
}
