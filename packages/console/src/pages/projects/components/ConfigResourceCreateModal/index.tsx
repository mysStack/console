/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */
import React, { useState } from 'react';
import { useQuery } from 'react-query';
import yaml from 'js-yaml';
import {
  Button,
  Input,
  InputPassword,
  Select,
  Steps,
  Switch,
  TabStep,
  Textarea,
} from '@kubed/components';
import { CreateModal, StandardFieldWidth, FormPane, IdentityFields, HeaderAction } from './styles';
import { CodeEditor } from '@kubed/code-editor';
import { Icon, Pattern, roleStore, safeAtob, safeBtoa } from '@ks-console/shared';
import Field from '../../../clusters/components/SecretSettings/ImagerRegistry/Wrapper';
import DataEntries from './DataEntries';
import RegistryFields from './RegistryFields';
import {
  Draft,
  ResourceModule,
  changeSecretType,
  initialDraft,
  parseDraft,
  typeLabels,
  validateData,
} from './model';

const aliasKey = 'kubesphere.io/alias-name';
const descriptionKey = 'kubesphere.io/description';
const roleKey = 'iam.kubesphere.io/role';
const labels = { secrets: 'SECRET', configmaps: 'CONFIGMAP', serviceaccounts: 'SERVICE_ACCOUNT' };

interface Props {
  module: ResourceModule;
  cluster?: string;
  namespace: string;
  confirmLoading?: boolean;
  onOk: (data: Draft) => void;
  onCancel: () => void;
}

function ProjectRole({
  cluster,
  namespace,
  value,
  onChange,
}: {
  cluster: string;
  namespace: string;
  value?: string;
  onChange: (role: string) => void;
}) {
  const { data: roles = [], isLoading } = useQuery(
    ['roles', 'create-serviceaccount', cluster, namespace],
    async () => {
      const result = await roleStore('roles').fetchList({
        cluster,
        namespace,
        limit: -1,
        sortBy: 'createTime',
      } as any);
      return result.data;
    },
  );
  return (
    <Field label={t('PROJECT_ROLE_SI')} desc={t('SELECT_PROJECT_ROLE_DESC')}>
      <Select
        allowClear
        loading={isLoading}
        value={value || undefined}
        onChange={role => onChange(role || '')}
        optionLabelProp="value"
      >
        {roles.map(({ name, description }: { name: string; description?: string }) => (
          <Select.Option key={name} value={name}>
            <strong>{name}</strong>
            {description && <div>{t(description)}</div>}
          </Select.Option>
        ))}
      </Select>
    </Field>
  );
}

export default function ConfigResourceCreateModal({
  module,
  cluster = '',
  namespace,
  onOk,
  onCancel,
  confirmLoading,
}: Props) {
  const account = module === 'serviceaccounts';
  const secret = module === 'secrets';
  const [draft, setDraft] = useState(() => initialDraft(module, namespace));
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState(false);
  const [yamlText, setYamlText] = useState<string | null>(null);
  const [error, setError] = useState('');
  const annotations = draft.metadata.annotations || {};
  const setAnnotation = (key: string, value: string) => {
    const next = { ...annotations };
    if (value) next[key] = value;
    else delete next[key];
    setDraft({ ...draft, metadata: { ...draft.metadata, annotations: next } });
  };

  function toggleYaml() {
    try {
      if (yamlText === null) setYamlText(yaml.dump(draft, { noRefs: true }));
      else {
        const parsed = parseDraft(yamlText, module, namespace);
        if (secret && parsed.stringData) {
          parsed.data = {
            ...parsed.data,
            ...Object.fromEntries(
              Object.entries(parsed.stringData).map(([key, value]) => [key, safeBtoa(value)]),
            ),
          };
          delete parsed.stringData;
        }
        setDraft(parsed);
        setYamlText(null);
      }
      setError('');
    } catch {
      setError(t('INVALID_YAML_FILE_FORMAT'));
    }
  }

  function advance() {
    let doc = draft;
    if (yamlText !== null) {
      try {
        doc = parseDraft(yamlText, module, namespace);
      } catch {
        setError(t('INVALID_YAML_FILE_FORMAT'));
        return;
      }
    }
    const { name, annotations: meta = {} } = doc.metadata;
    if (!name || name.length > 63 || !Pattern.PATTERN_NAME.test(name)) {
      setError(t(name ? 'INVALID_NAME_DESC' : 'NAME_EMPTY_DESC'));
      return;
    }
    if (
      meta[aliasKey] &&
      (meta[aliasKey].length > 63 || !Pattern.PATTERN_ALIAS_NAME.test(meta[aliasKey]))
    ) {
      setError(t('CONFIG_CREATE_ALIAS_RULE'));
      return;
    }
    setError('');
    if (yamlText === null && !account && step === 0) {
      setStep(1);
      return;
    }
    const invalid = validateData(doc);
    if (invalid) {
      setError(t(invalid));
      return;
    }
    onOk(doc);
  }

  const basic = (
    <>
      <IdentityFields>
        <Field required label={t('NAME')} desc={t('NAME_DESC')}>
          <Input
            name="metadata.name"
            autoFocus
            maxLength={63}
            value={draft.metadata.name}
            onChange={e =>
              setDraft({ ...draft, metadata: { ...draft.metadata, name: e.target.value } })
            }
          />
        </Field>

        <Field label={t('ALIAS')} desc={t('CONFIG_CREATE_ALIAS_RULE')}>
          <Input
            name={aliasKey}
            maxLength={63}
            value={annotations[aliasKey] || ''}
            onChange={e => setAnnotation(aliasKey, e.target.value)}
          />
        </Field>
      </IdentityFields>
      <StandardFieldWidth>
        <Field label={t('DESCRIPTION')} desc={t('DESCRIPTION_DESC')}>
          <Textarea
            name={descriptionKey}
            maxLength={256}
            rows={2}
            value={annotations[descriptionKey] || ''}
            onChange={e => setAnnotation(descriptionKey, e.target.value)}
          />
        </Field>
      </StandardFieldWidth>
      {account && (
        <StandardFieldWidth>
          <ProjectRole
            cluster={cluster}
            namespace={namespace}
            value={annotations[roleKey]}
            onChange={v => setAnnotation(roleKey, v)}
          />
        </StandardFieldWidth>
      )}
    </>
  );

  function secretField(key: string, label: string, multiline = false) {
    const props = {
      name: key,
      value: draft.stringData?.[key] ?? safeAtob(draft.data?.[key]),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const stringData = { ...draft.stringData };
        delete stringData[key];
        setDraft({
          ...draft,
          data: { ...draft.data, [key]: safeBtoa(e.target.value) },
          ...(draft.stringData ? { stringData } : {}),
        });
      },
    };
    return (
      <Field required label={t(label)}>
        {multiline ? (
          <Textarea {...props} rows={6} resize />
        ) : key === 'password' ? (
          <InputPassword {...props} type="password" autoComplete="new-password" />
        ) : (
          <Input {...props} autoComplete="off" />
        )}
      </Field>
    );
  }

  function dataFields() {
    const registry = draft.type === 'kubernetes.io/dockerconfigjson';
    const entries = { ...draft.data };
    if (registry) delete entries['.dockerconfigjson'];
    return (
      <>
        {secret && !editing && (
          <StandardFieldWidth>
            <Field label={t('TYPE')} desc={t('SECRET_TYPE_DESC')}>
              <Select
                showSearch
                optionFilterProp="label"
                value={draft.type || 'Opaque'}
                options={Object.entries(typeLabels).map(([value, label]) => ({
                  value,
                  label: t(label),
                }))}
                onChange={type => {
                  setDraft(changeSecretType(draft, type));
                  setError('');
                }}
              />
            </Field>
          </StandardFieldWidth>
        )}
        {draft.type === 'kubernetes.io/tls' ? (
          <StandardFieldWidth>
            {secretField('tls.crt', 'CERTIFICATE', true)}
            {secretField('tls.key', 'PRIVATE_KEY_TCAP', true)}
          </StandardFieldWidth>
        ) : draft.type === 'kubernetes.io/basic-auth' ? (
          <StandardFieldWidth>
            {secretField('username', 'USERNAME')}
            {secretField('password', 'PASSWORD')}
          </StandardFieldWidth>
        ) : (
          <>
            {registry && (
              <div className="registry-fields" hidden={editing} style={{ marginBottom: 12 }}>
                <RegistryFields cluster={cluster} draft={draft} onChange={setDraft} />
              </div>
            )}
            <DataEntries
              secret={secret}
              reservedKey={registry ? '.dockerconfigjson' : undefined}
              data={entries}
              editing={editing}
              onEdit={setEditing}
              onChange={data =>
                setDraft({
                  ...draft,
                  data:
                    registry && draft.data?.['.dockerconfigjson']
                      ? { ...data, '.dockerconfigjson': draft.data['.dockerconfigjson'] }
                      : data,
                })
              }
            />
          </>
        )}
      </>
    );
  }
  const codeMode = yamlText !== null;
  const title = t('CREATE_NAME', { name: t(labels[module]) });
  const pane = (content: React.ReactNode) => (
    <FormPane>
      {content}
      {error && (
        <div role="alert" style={{ marginTop: 12, color: '#c4382a' }}>
          {error}
        </div>
      )}
    </FormPane>
  );
  return (
    <CreateModal
      visible
      width={960}
      headerExtra={
        <HeaderAction>
          <Switch
            variant="button"
            label={t('EDIT_YAML')}
            disabled={editing || confirmLoading}
            checked={codeMode}
            onChange={toggleYaml}
          />
        </HeaderAction>
      }
      title={title}
      onCancel={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>{t('CANCEL')}</Button>
          {!codeMode && step === 1 && (
            <Button
              disabled={editing || confirmLoading}
              onClick={() => {
                setStep(0);
                setError('');
              }}
            >
              {t('PREVIOUS')}
            </Button>
          )}
          <Button
            color="secondary"
            disabled={editing}
            loading={confirmLoading}
            onClick={advance}
            data-test={!codeMode && !account && step === 0 ? 'modal-next' : 'modal-create'}
          >
            {t(!codeMode && !account && step === 0 ? 'NEXT' : 'CREATE')}
          </Button>
        </>
      }
    >
      {codeMode ? (
        pane(<CodeEditor mode="yaml" value={yamlText || ''} onChange={setYamlText} />)
      ) : account ? (
        pane(basic)
      ) : (
        <Steps active={step} variant="tab">
          <TabStep
            label={t('BASIC_INFORMATION')}
            icon={<Icon name="appcenter" size={40} />}
            description={t('NOT_SET')}
            progressDescription={t('CURRENT')}
            completedDescription={t('FINISHED')}
          >
            {pane(basic)}
          </TabStep>
          <TabStep
            label={t('DATA_SETTINGS')}
            icon={<Icon name="appcenter" size={40} />}
            description={t('NOT_SET')}
            progressDescription={t('CURRENT')}
            completedDescription={t('FINISHED')}
          >
            {pane(dataFields())}
          </TabStep>
        </Steps>
      )}
    </CreateModal>
  );
}
