import React, { useState } from 'react';
import { Alert, Button, Checkbox, Input, InputPassword, Switch } from '@kubed/components';
import { safeAtob, safeBtoa, secretStore } from '@ks-console/shared';
import Field from '../../../clusters/components/SecretSettings/ImagerRegistry/Wrapper';
import SchemeInput from '../../../clusters/components/SchemeInput';
import { IdentityFields, PasswordValidation, DefaultRegistryOption } from './styles';
import { registryDefault, skipCertificate } from './model';
import type { Draft } from './model';

function readRegistry(draft: Draft) {
  try {
    const text =
      draft.stringData?.['.dockerconfigjson'] ?? safeAtob(draft.data?.['.dockerconfigjson']);
    const auths = JSON.parse(text).auths;
    const url = Object.keys(auths)[0];
    if (url !== undefined) return { ...auths[url], url };
  } catch {
    /* An empty draft has no Docker configuration yet. */
  }
  return { url: '', username: '', password: '', email: '' };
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
  const [fields, setFields] = useState(() => readRegistry(draft));
  const [message, setMessage] = useState('');
  const [checking, setChecking] = useState(false);
  function change(key: string, value: string) {
    const next = { ...fields, [key]: value };
    setFields(next);
    setMessage('');
    const { url, username, password, email } = next;

    const data = { ...draft.data };
    const stringData = { ...draft.stringData };
    delete stringData['.dockerconfigjson'];
    if (url || username || password || email) {
      data['.dockerconfigjson'] = safeBtoa(
        JSON.stringify({
          auths: {
            [url]: {
              username,
              password,
              email,
              auth: username && password ? safeBtoa(username + ':' + password) : undefined,
            },
          },
        }),
      );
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
