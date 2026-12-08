import yaml from 'js-yaml';
import { Base64 } from 'js-base64';

export const kinds = {
  secrets: 'Secret',
  configmaps: 'ConfigMap',
  serviceaccounts: 'ServiceAccount',
} as const;
export type ResourceModule = keyof typeof kinds;
export interface Draft {
  apiVersion: string;
  kind: string;
  metadata: { name: string; namespace: string; annotations?: Record<string, string> };
  type?: string;
  data?: Record<string, string>;
  stringData?: Record<string, string>;
}

export function initialDraft(module: ResourceModule, namespace: string): Draft {
  return {
    apiVersion: 'v1',
    kind: kinds[module],
    metadata: { name: '', namespace },
    ...(module === 'secrets' ? { type: 'Opaque' } : {}),
    ...(module !== 'serviceaccounts' ? { data: {} } : {}),
  };
}

function stringMap(value: unknown): boolean {
  return (
    value === undefined ||
    (value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.values(value).every(entry => typeof entry === 'string'))
  );
}

export function parseDraft(text: string, module: ResourceModule, namespace: string): Draft {
  const parsed = yaml.load(text, { schema: yaml.JSON_SCHEMA }) as Draft;
  if (
    !parsed ||
    parsed.apiVersion !== 'v1' ||
    parsed.kind !== kinds[module] ||
    !parsed.metadata ||
    typeof parsed.metadata !== 'object' ||
    Array.isArray(parsed.metadata) ||
    (parsed.metadata.namespace !== undefined && parsed.metadata.namespace !== namespace) ||
    (parsed.metadata.name !== undefined && typeof parsed.metadata.name !== 'string') ||
    (parsed.type !== undefined && typeof parsed.type !== 'string') ||
    !stringMap(parsed.metadata.annotations) ||
    !stringMap(parsed.data) ||
    !stringMap(parsed.stringData)
  ) {
    throw new Error('INVALID_YAML_FILE_FORMAT');
  }
  return {
    ...parsed,
    metadata: { ...parsed.metadata, namespace, name: parsed.metadata.name ?? '' },
  };
}

export const typeLabels: Record<string, string> = {
  Opaque: 'DEFAULT',
  'kubernetes.io/tls': 'TLS_INFORMATION',
  'kubernetes.io/dockerconfigjson': 'IMAGE_REGISTRY_INFORMATION',
  'kubernetes.io/basic-auth': 'USERNAME_PASSWORD',
};

export function validateData(draft: Draft): string | undefined {
  if (draft.kind !== 'Secret') return;
  const data = { ...draft.data, ...draft.stringData };
  switch (draft.type || 'Opaque') {
    case 'Opaque':
      return Object.keys(data).length ? undefined : 'ENTER_DATA_DESC';
    case 'kubernetes.io/tls':
      return !data['tls.crt']
        ? 'CREDENTIAL_NAME_EMPTY_DESC'
        : !data['tls.key']
          ? 'ENTER_PRIVATE_KEY_DESC'
          : undefined;
    case 'kubernetes.io/basic-auth':
      return !data.username
        ? 'USERNAME_EMPTY_DESC'
        : !data.password
          ? 'PASSWORD_EMPTY_DESC'
          : undefined;
    case 'kubernetes.io/dockerconfigjson':
      try {
        const text =
          draft.stringData?.['.dockerconfigjson'] ??
          Base64.decode(draft.data?.['.dockerconfigjson'] || '');
        const config = JSON.parse(text);
        if (config.credsStore || Object.keys(config.credHelpers || {}).length) return;
        const entries = Object.entries(config.auths || {});
        if (
          entries.length &&
          entries.every(([host, value]) => {
            const auth = value as Record<string, string>;
            return (
              host.replace(/^https?:\/\//, '') &&
              (auth.auth || auth.identitytoken || (auth.username && auth.password))
            );
          })
        )
          return;
      } catch {
        /* An incomplete or invalid Docker configuration cannot be submitted. */
      }
      return 'IMAGE_REGISTRY_REQUIRED_DESC';
  }
}

export const registryDefault = 'secret.kubesphere.io/is-default-class';
export const skipCertificate = 'secret.kubesphere.io/force-insecure';

export function changeSecretType(draft: Draft, type: string): Draft {
  const annotations = { ...draft.metadata.annotations };
  delete annotations[registryDefault];
  delete annotations[skipCertificate];
  if (type === 'kubernetes.io/dockerconfigjson') annotations[skipCertificate] = 'true';
  const next = { ...draft, type, data: {}, metadata: { ...draft.metadata, annotations } };
  delete next.stringData;
  return next;
}
