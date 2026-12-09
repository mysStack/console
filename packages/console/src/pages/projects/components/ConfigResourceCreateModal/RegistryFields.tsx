import React, { useState } from 'react';
import { Alert, Button, Checkbox, Input, InputPassword, Switch } from '@kubed/components';
import { safeAtob, safeBtoa, secretStore } from '@ks-console/shared';
import Field from '../../../clusters/components/SecretSettings/ImagerRegistry/Wrapper';
import SchemeInput from '../../../clusters/components/SchemeInput';
import { IdentityFields, PasswordValidation, DefaultRegistryOption } from './styles';
import { registryDefault, skipCertificate } from './model';
import type { Draft } from './model';

function readConfig(draft: Draft) {
  try {
    const text =
      draft.stringData?.['.dockerconfigjson'] ?? safeAtob(draft.data?.['.dockerconfigjson']);
    return JSON.parse(text) || {};
  } catch {
    /* An empty draft has no Docker configuration yet. */
  }
  return {};
}

export default function RegistryFields({
  draft,
  cluster,
  onChange,
}: {
  draft: Draft;
  cluster: string;
  onChange: (draft: Draft) => void;
}) {
  const [original] = useState(() => readConfig(draft));
  const firstUrl = Object.keys(original.auths || {})[0] ?? '';
  const initial = original.auths?.[firstUrl] || {};
  const [fields, setFields] = useState(() => ({ ...initial, url: firstUrl }));
  const [message, setMessage] = useState('');
  const [checking, setChecking] = useState(false);
  function change(key: string, value: string) {
    const next = { ...fields, [key]: value };
    if (key === 'url' && value !== firstUrl && original.auths?.[value]) return;
    setFields(next);
    setMessage('');
    const { url, username, password, email } = next;

    const data = { ...draft.data };
    const stringData = { ...draft.stringData };
    delete stringData['.dockerconfigjson'];
    if (url || username || password || email) {
      const entry = { ...initial, username, password, email };
      if (username !== initial.username || password !== initial.password) {
        entry.auth = username && password ? safeBtoa(username + ':' + password) : undefined;
      }
      // Keep the displayed registry first when reopening a multi-registry Secret.
      const auths = {
        [url]: entry,
        ...Object.fromEntries(
          Object.entries(original.auths || {}).filter(([host]) => host !== firstUrl),
        ),
      };
      data['.dockerconfigjson'] = safeBtoa(JSON.stringify({ ...original, auths }));
    } else delete data['.dockerconfigjson'];
    onChange({
      ...draft,
      data,
      ...(draft.stringData ? { stringData } : {}),
    });
  }
  function option(key: string, checked: boolean) {
    setMessage('');
    onChange({
      ...draft,
      metadata: {
        ...draft.metadata,
        annotations: {
          ...draft.metadata.annotations,
          [key]: String(checked),
        },
      },
    });
  }
  async function verify() {
    if (!fields.url.replace(/^https?:\/\//, '') || !fields.username || !fields.password) {
      setMessage(t('IMAGE_REGISTRY_REQUIRED_DESC'));
      return;
    }
    setChecking(true);
    try {
      const result = await secretStore.validateImageRegistrySecret({
        fedFormTemplate: draft,
        cluster,
        namespace: draft.metadata.namespace,
        name: draft.metadata.name,
      });
      setMessage(result.validate ? t('REGISTRY_SECRET_VER_SUC') : t('REGISTRY_SECRET_VER_ERR'));
    } finally {
      setChecking(false);
    }
  }
  return (
    <>
      <IdentityFields>
        <div>
          <Field required label={t('REGISTRY_ADDRESS_TCAP')} desc={t('REGISTRY_ADDRESS_TIP')}>
            <SchemeInput value={fields.url} onChange={(v: string) => change('url', v)} />
          </Field>
          <Checkbox
            name="skipCertificate"
            checked={draft.metadata.annotations?.[skipCertificate] === 'true'}
            label={t('REGISTRY_SKIP_CERTIFICATE')}
            onChange={e => option(skipCertificate, e.target.checked)}
          />
        </div>
        <Field required label={t('USERNAME')}>
          <Input
            name="registryUsername"
            value={fields.username || ''}
            autoComplete="off"
            onChange={e => change('username', e.target.value)}
          />
        </Field>
        <Field label={t('EMAIL')}>
          <Input
            name="registryEmail"
            value={fields.email || ''}
            onChange={e => change('email', e.target.value)}
          />
        </Field>
        <Field required label={t('PASSWORD')}>
          <PasswordValidation>
            <InputPassword
              type="password"
              name="registryPassword"
              autoComplete="new-password"
              value={fields.password || ''}
              onChange={e => change('password', e.target.value)}
            />
            <Button loading={checking} onClick={verify}>
              {t('VALIDATE')}
            </Button>
          </PasswordValidation>
        </Field>
      </IdentityFields>
      <DefaultRegistryOption>
        <Switch
          id="default-registry"
          checked={draft.metadata.annotations?.[registryDefault] === 'true'}
          onChange={v => option(registryDefault, v)}
        />
        <div>
          <label htmlFor="default-registry">{t('SET_AS_DEFAULT')}</label>
          <div className="desc">{t('SET_AS_DEFAULT_REGISTRY_DESC')}</div>
        </div>
      </DefaultRegistryOption>
      <Alert
        showIcon={false}
        type={message && message !== t('REGISTRY_SECRET_VER_SUC') ? 'error' : 'info'}
      >
        {message || t('IMAGE_REGISTRY_VALIDATE_TIP')}
      </Alert>
    </>
  );
}
