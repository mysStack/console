import React, { useState } from 'react';
import { Button, Col, Input, InputPassword, Row } from '@kubed/components';
import { safeAtob, safeBtoa, secretStore } from '@ks-console/shared';
import Field from '../../../clusters/components/SecretSettings/ImagerRegistry/Wrapper';
import SchemeInput from '../../../clusters/components/SchemeInput';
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
    const annotations = { ...draft.metadata.annotations };
    if (url.startsWith('http://')) annotations['secret.kubesphere.io/force-insecure'] = 'true';
    else delete annotations['secret.kubesphere.io/force-insecure'];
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
      metadata: { ...draft.metadata, annotations },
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
      <Row>
        <Col span={6}>
          <Field label={t('REGISTRY_ADDRESS_TCAP')}>
            <SchemeInput value={fields.url} onChange={(v: string) => change('url', v)} />
          </Field>
        </Col>
        <Col span={6}>
          <Field label={t('USERNAME')}>
            <Input
              name="registryUsername"
              value={fields.username || ''}
              autoComplete="off"
              onChange={e => change('username', e.target.value)}
            />
          </Field>
        </Col>
      </Row>
      <Row>
        <Col span={6}>
          <Field label={t('EMAIL')}>
            <Input
              name="registryEmail"
              value={fields.email || ''}
              onChange={e => change('email', e.target.value)}
            />
          </Field>
        </Col>
        <Col span={6}>
          <Field label={t('PASSWORD')}>
            <InputPassword
              name="registryPassword"
              autoComplete="new-password"
              value={fields.password || ''}
              onChange={e => change('password', e.target.value)}
            />
          </Field>
        </Col>
      </Row>
      <Button loading={checking} onClick={verify}>
        {t('VALIDATE')}
      </Button>{' '}
      {message && <span role="status">{message}</span>}
    </>
  );
}
