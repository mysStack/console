/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import { get } from 'lodash';

import baseStore from './store';
import type { FormattedSecret, OriginalSecret } from '../types';
import { request, getOriginData, getBaseInfo, safeAtob, parser } from '../utils';
import { SECRET_METADATA_ACCEPT, toSecretNameList } from './secretNameList';

import {
  createDefaultRegistry,
  defaultRegistryKey,
  selectDefaultRegistry,
} from './createDefaultRegistry';
import type { PathParams } from '../types';

const module = 'secrets';

const secretDataParser = (data: OriginalSecret) => {
  if (data.type === 'kubernetes.io/basic-auth') {
    return Object.entries(get(data, 'data', {})).reduce(
      (prev, [key, value]) => ({
        ...prev,
        [key]: safeAtob(value) === 'undefined' ? '' : safeAtob(value),
      }),
      {},
    );
  }

  return Object.entries(get(data, 'data', {})).reduce(
    (prev, [key, value]) => ({
      ...prev,
      [key]:
        key === '.dockerconfigjson' ? parser.safeParseJSON(safeAtob(value), {}) : safeAtob(value),
    }),
    {},
  );
};

const mapper = (item: OriginalSecret): FormattedSecret => {
  return {
    ...getBaseInfo<OriginalSecret>(item),
    type: get(item, 'type', ''),
    data: secretDataParser(item),
    labels: get(item, 'metadata.labels', {}) as FormattedSecret['labels'],
    namespace: get(item, 'metadata.namespace'),
    annotations: get(item, 'metadata.annotations', {}) as FormattedSecret['annotations'],
    _originData: getOriginData<OriginalSecret>(item, {
      ownerReferences: true, // ??? fixed: console/pull/3262
    }),
  };
};

const { getPath, getListUrl, ...BaseStore } = baseStore<FormattedSecret>({ module, mapper });

const validateImageRegistrySecret = async ({
  fedFormTemplate,
  cluster,
  namespace,
  name,
}: any): Promise<any> => {
  const url = `kapis/resources.kubesphere.io/v1alpha3${getPath({
    namespace,
    cluster,
  })}/registrysecrets/${name}/verify`;
  const result = {
    validate: true,
    reason: '',
  };

  await request
    .post(url, fedFormTemplate, { headers: { 'x-ignore-error-notify': 'true' } })
    .then()
    .catch((err: any) => {
      const msg = get(err, 'response.data', '');
      if (msg) {
        result.reason = t(msg);
      }
      result.validate = false;
    });

  return result;
};

const metadataHeaders = { Accept: 'application/json;as=PartialObjectMetadata;g=meta.k8s.io;v=v1' };
function registryOperations(params: PathParams) {
  return {
    list: async () => {
      const result: any = await request.get(getListUrl(params), {
        params: { fieldSelector: 'type=kubernetes.io/dockerconfigjson' },
        headers: { Accept: SECRET_METADATA_ACCEPT },
      });
      return result.items.map((item: any) => item.metadata);
    },
    mark: async (
      { name, uid, resourceVersion }: { name: string; uid: string; resourceVersion: string },
      enabled: boolean,
    ) => {
      const result: any = await BaseStore.patch(
        { ...params, name },
        {
          metadata: {
            uid,
            resourceVersion,
            annotations: { [defaultRegistryKey]: String(enabled) },
          },
        },
        { headers: metadataHeaders },
      );
      return result.metadata;
    },
  };
}

const store = {
  getPath,
  ...BaseStore,
  module,
  mapper,
  validateImageRegistrySecret,
  createProjectDefaultRegistry: (params: PathParams, draft: Record<string, any>) => {
    return createDefaultRegistry({
      ...registryOperations(params),
      create: async () => {
        const metadata = {
          ...draft.metadata,
          annotations: { ...draft.metadata.annotations, [defaultRegistryKey]: 'false' },
        };
        const result: any = await request.post(
          getListUrl(params),
          { ...draft, metadata },
          { headers: metadataHeaders },
        );
        return result.metadata;
      },
    });
  },
  selectProjectDefaultRegistry: (
    params: PathParams,
    target: Pick<FormattedSecret, 'name' | 'uid'>,
  ) => {
    if (!params.namespace || !target.uid) return Promise.resolve(false);
    return selectDefaultRegistry(target, registryOperations(params));
  },
  isDefaultRegistry: (record: FormattedSecret) =>
    record.type === 'kubernetes.io/dockerconfigjson' &&
    record.annotations?.[defaultRegistryKey] === 'true',
  /** Fetch only Secret metadata names; never maps or decodes Secret.data. */
  fetchNameListByK8s: async ({ cluster, namespace, ...params }: any = {}): Promise<string[]> => {
    const result: any = await request.get(getListUrl({ cluster, namespace, module }), {
      params,
      headers: { Accept: SECRET_METADATA_ACCEPT },
    });
    return Array.isArray(result?.items) ? toSecretNameList(result.items) : [];
  },
};

export default store;
