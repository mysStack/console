/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from 'react-query';
import { Card, Loading } from '@kubed/components';
import LegacyEnvVariables from '../../../../../../../clusters/components/EnvVariables';
import { configMapStore, Icon, request, useCacheStore as useStore } from '@ks-console/shared';
import {
  CardWrapper,
  Header,
  TitleWrapper,
  Operation,
  ContentWrapper,
  UlWrapper,
} from '../../../../../../../clusters/components/Cards/Containers/EnvVariables/styles';
import {
  ContainerConfigReferenceSummary,
  ContainerEnvironmentHeading,
} from '../../../../../../components/ConfigReference/ConfigReferenceSummary';
import { matchesDeploymentScope } from '../../../../../Deployments/nativeDeploymentModel';
import {
  getExplicitConfigMapTargets,
  getNativeDeploymentContainers,
  getNativeExplicitEnvironmentRows,
  ScopedContainerEnvironment,
} from './nativeEnvModel';

function ContainerEnvironmentContent({
  container,
  cluster,
  namespace,
}: {
  container: ScopedContainerEnvironment;
  cluster: string;
  namespace: string;
}) {
  const targets = useMemo(() => getExplicitConfigMapTargets(container.env), [container.env]);
  const query = useQuery(
    ['native-deployment-env-configmaps', cluster, namespace, targets],
    async () => {
      const pairs = await Promise.all(
        targets.map(async name => {
          try {
            const source: any = await request.get(
              configMapStore.getDetailUrl({ cluster, namespace, name }),
              {
                headers: { 'x-ignore-error-notify': 'true' },
              },
            );
            return [name, source?.data || {}] as const;
          } catch {
            // Denied or removed references should not blank the other env rows.
            return [name, {}] as const;
          }
        }),
      );
      return new Map<string, Record<string, unknown>>(pairs);
    },
    { enabled: targets.length > 0, retry: false, cacheTime: 0 },
  );
  const rows = getNativeExplicitEnvironmentRows(container.env, query.data || new Map());
  return (
    <ContentWrapper
      data-test="native-config-reference-env"
      onClick={event => event.stopPropagation()}
    >
      <ContainerEnvironmentHeading count={container.env.length} />
      {rows.length > 0 && (
        <UlWrapper>
          {rows.map((item, index) => (
            <li key={item.name + ':' + index} data-test="native-explicit-env-row">
              <div>{item.name}</div>
              <div>{item.value}</div>
            </li>
          ))}
        </UlWrapper>
      )}
      <ContainerConfigReferenceSummary
        container={container}
        cluster={cluster}
        namespace={namespace}
      />
    </ContentWrapper>
  );
}

function ContainerEnvironment({
  container,
  cluster,
  namespace,
  expand,
}: {
  container: ScopedContainerEnvironment;
  cluster: string;
  namespace: string;
  expand: boolean;
}) {
  const [expanded, setExpanded] = useState(expand);
  return (
    <CardWrapper>
      <Card hoverable style={{ cursor: 'pointer' }} onClick={() => setExpanded(value => !value)}>
        <Header style={!expanded ? { marginBottom: 0 } : undefined}>
          <TitleWrapper>
            <Icon name="docker" size={20} />
            {t(container.type === 'init' ? 'INIT_CONTAINER_VALUE' : 'CONTAINER_VALUE', {
              value: container.name,
            })}
          </TitleWrapper>
          <Operation
            isExpand={expanded}
            role="button"
            tabIndex={0}
            aria-expanded={expanded}
            aria-label={container.name}
            onClick={event => {
              event.stopPropagation();
              setExpanded(value => !value);
            }}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                event.stopPropagation();
                setExpanded(value => !value);
              }
            }}
          >
            <Icon name="caret-down" size={12} variant="light" />
          </Operation>
        </Header>
        {expanded && (
          <ContainerEnvironmentContent
            container={container}
            cluster={cluster}
            namespace={namespace}
          />
        )}
      </Card>
    </CardWrapper>
  );
}

const Env = () => {
  const params = useParams<'workspace' | 'cluster' | 'namespace' | 'name'>();
  const [props] = useStore('DeploymentDetailProps');
  const detail = props?.detail;
  if (!params.workspace) return <LegacyEnvVariables detailPropsName="DeploymentDetailProps" />;
  if (!matchesDeploymentScope(detail, params)) return <Loading className="page-loading" />;
  const containers = getNativeDeploymentContainers(detail);
  return (
    <div data-test="native-deployment-env" data-project={params.namespace}>
      {containers.map((container, index) => (
        <ContainerEnvironment
          key={[
            params.cluster,
            params.namespace,
            params.name,
            detail.uid,
            container.type,
            container.name,
          ].join(':')}
          container={container}
          cluster={params.cluster!}
          namespace={params.namespace!}
          expand={index === 0}
        />
      ))}
    </div>
  );
};

export default Env;
