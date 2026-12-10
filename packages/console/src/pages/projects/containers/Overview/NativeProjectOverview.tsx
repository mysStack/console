import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from 'react-query';
import { get } from 'lodash';
import { Button, Loading } from '@kubed/components';
import { Project } from '@kubed/icons';
import {
  ClusterAliasName,
  FormattedNamespace,
  getDisplayName,
  getPath,
  Icon,
  Image,
  isMultiCluster,
  hasClusterModule,
  hasKSModule,
  hasPermission,
  joinSelector,
  limitRangesStore,
  quotaStore,
  request,
  openpitrixStore,
  useUrl,
} from '@ks-console/shared';
import ResourceStatus from '../../../clusters/containers/Projects/detail/ResourceStatus';
import { useQueryProjectLimitRanges } from '../../../clusters/stores/project';
import { useProjectEditDefaultQuotasModal } from '../../../clusters/containers/Projects/hooks/useProjectModals';
import { useProjectEditQuotasModal } from '../../../../actions/project';
import ProjectRank from './ProjectRank';
import { ModalProvider } from '../../../../components/useModal/ModalProvider';
import { getProjectResourceHref, ProjectScope } from './nativeOverviewModel';
import {
  AppTile,
  AppsGrid,
  AppsHeader,
  BannerDetails,
  BannerHeader,
  BannerHeadline,
  BannerImage,
  BannerText,
  BaseBanner,
  HelpCard,
  HelpHeader,
  HelpLink,
  OverviewColumns,
  OverviewSurface,
  OverviewTitle,
  QuotaNotice,
} from './nativeOverviewStyles';

function ProjectApps({ scope }: { scope: ProjectScope }) {
  const query = useQuery(
    ['nativeProjectOverviewApps', scope],
    () =>
      request.get<never, any>(`${openpitrixStore.defaultUrl}${getPath(scope)}/applications`, {
        params: {
          limit: 3,
          labelSelector: joinSelector({
            'kubesphere.io/workspace': scope.workspace,
            'kubesphere.io/cluster': scope.cluster,
            'kubesphere.io/namespace': scope.namespace,
          }),
        },
        headers: { 'x-ignore-error-notify': 'true' },
      }),
    { retry: false },
  );
  const items = Array.isArray(query.data?.items) ? query.data.items : [];
  const status = get(query.error, 'response.status');
  if (status === 401 || status === 403 || (!items.length && !query.isError)) return null;
  const prefix = getProjectResourceHref(scope, 'applications/template');
  return (
    <OverviewSurface data-test="native-overview-apps">
      <AppsHeader>
        <span>{t('INSTALLED_APPS')}</span>
        {items.length > 0 && <Link to={prefix}>{t('VIEW_MORE')}</Link>}
      </AppsHeader>
      {query.isError && (
        <p role="status" style={{ margin: '0 12px 12px' }}>
          {t('FAILED')}
        </p>
      )}
      <AppsGrid>
        {items.slice(0, 3).map((item: any) => {
          const resourceName = item.cluster_id || item.metadata?.name || item.name;
          const displayName =
            getDisplayName(item.metadata ? { ...item, ...item.metadata } : item) || resourceName;
          return resourceName ? (
            <Link key={resourceName} to={prefix + '/' + encodeURIComponent(resourceName)}>
              <AppTile>
                <Image
                  iconSize={40}
                  iconLetter={item.app?.name || displayName}
                  src={item.app?.icon || '/assets/default-app.svg'}
                />
                <div>
                  <strong title={displayName}>{displayName}</strong>
                  <p title={item.description}>{item.description || '-'}</p>
                </div>
              </AppTile>
            </Link>
          ) : null;
        })}
      </AppsGrid>
    </OverviewSurface>
  );
}

function QuotaReminders({ scope, detail }: { scope: ProjectScope; detail: FormattedNamespace }) {
  const { cluster, namespace, workspace } = scope;
  const quotas = useQuery(
    ['nativeProjectOverviewQuotas', cluster, namespace],
    () => quotaStore.fetchListByK8s({ cluster, namespace }),
    { retry: false },
  );
  const limits = useQueryProjectLimitRanges({ cluster, namespace });
  const { openWithDeps: openQuota, close: closeQuota } = useProjectEditQuotasModal({
    deps: { data: detail },
  });
  const { openWithDeps: openLimits, close: closeLimits } = useProjectEditDefaultQuotasModal({
    deps: { limitranges: limits.data, data: detail },
  });
  const showQuota = quotas.isSuccess && Array.isArray(quotas.data) && quotas.data.length === 0;
  const showLimits = limits.isSuccess && Array.isArray(limits.data) && limits.data.length === 0;
  return (
    <>
      {showQuota && (
        <QuotaNotice data-test="native-overview-quota">
          <Icon name="exclamation" size={40} />
          <div>
            <strong>{t('PROJECT_QUOTAS_NOT_SET')}</strong>
            <p>{t('PROJECT_QUOTAS_DESC')}</p>
          </div>
          <Button
            color="secondary"
            shadow
            onClick={() =>
              openQuota(({ data: project }) => [
                { store: quotaStore, detail: project },
                {
                  detail: project,
                  params: { cluster, namespace, workspace, name: namespace },
                  onSuccess: () => {
                    closeQuota();
                    quotas.refetch();
                  },
                },
              ])
            }
          >
            {t('EDIT_QUOTAS')}
          </Button>
        </QuotaNotice>
      )}
      {showLimits && (
        <QuotaNotice data-test="native-overview-limits">
          <Icon name="exclamation" size={40} />
          <div>
            <strong>{t('DEFAULT_CONTAINER_QUOTAS_NOT_SET')}</strong>
            <p>{t('DEFAULT_CONTAINER_QUOTAS_DESC')}</p>
          </div>
          <Button
            color="secondary"
            shadow
            onClick={() =>
              openLimits(({ limitranges, data: project } = {}) => [
                { detail: limitranges?.[0], params: scope, workspace, store: limitRangesStore },
                {
                  params: scope,
                  detail: limitranges?.[0],
                  projectDetail: project,
                  onSuccess: () => {
                    closeLimits();
                    limits.refetch();
                  },
                },
              ])
            }
          >
            {t('EDIT_QUOTAS')}
          </Button>
        </QuotaNotice>
      )}
    </>
  );
}

function OverviewContent() {
  const params = useParams<'workspace' | 'cluster' | 'namespace'>();
  const scope = {
    workspace: params.workspace || '',
    cluster: params.cluster || '',
    namespace: params.namespace || '',
  };
  const { workspace, cluster, namespace } = scope;
  const detail = useQueryClient().getQueryData<FormattedNamespace>([
    'project',
    'detail',
    cluster,
    namespace,
    workspace,
  ]);
  const docsMembers = useUrl({ module: 'project_members' }).getDocsUrl();
  const docsGateway = useUrl({ module: 'internet' }).getDocsUrl();
  if (!workspace || !cluster || !namespace || !detail || detail.name !== namespace)
    return <Loading className="page-loading" />;
  const canEdit = hasPermission({
    workspace,
    cluster,
    project: namespace,
    module: 'project-settings',
    action: 'edit',
  });
  return (
    <div data-test="native-project-overview" data-project={namespace}>
      <OverviewTitle>{t('OVERVIEW')}</OverviewTitle>
      <OverviewColumns>
        <section>
          <BaseBanner data-test="native-overview-base">
            <BannerHeader>
              <Project size={40} />
              <BannerHeadline>
                <div title={getDisplayName(detail)}>{getDisplayName(detail)}</div>
                <p title={detail.description}>{detail.description || '-'}</p>
              </BannerHeadline>
            </BannerHeader>
            <BannerDetails>
              {isMultiCluster() && (
                <BannerText>
                  <div>
                    <ClusterAliasName cluster={cluster} />
                  </div>
                  <p>{t('CLUSTER')}</p>
                </BannerText>
              )}
              <BannerText>
                <div>
                  <Link to={'/workspaces/' + workspace + '/overview'}>{workspace}</Link>
                </div>
                <p>{t('WORKSPACE')}</p>
              </BannerText>
              <BannerText>
                <div>{detail.creator || '-'}</div>
                <p>{t('CREATOR')}</p>
              </BannerText>
            </BannerDetails>
            <BannerImage src="/assets/project-overview.svg" alt="" />
          </BaseBanner>
          {canEdit && (
            <QuotaReminders key={cluster + '/' + namespace} scope={scope} detail={detail} />
          )}
          {hasKSModule('openpitrix') && <ProjectApps scope={scope} />}
          <ResourceStatus
            enablePhysical
            resourceLink={(module, status) => getProjectResourceHref(scope, module, status)}
          />
        </section>
        <aside>
          {(docsMembers || docsGateway) && (
            <HelpCard data-test="native-overview-help">
              <HelpHeader>
                <Icon name="question" size={24} />
                {t('TIPS')}
              </HelpHeader>
              {docsMembers && (
                <HelpLink>
                  <a href={docsMembers} target="_blank" rel="noreferrer noopener">
                    💁 {t('HOW_TO_INVITE_USERS')}
                  </a>
                </HelpLink>
              )}
              {docsGateway && (
                <HelpLink>
                  <a href={docsGateway} target="_blank" rel="noreferrer noopener">
                    💁 {t('HOW_TO_SET_PROJECT_GATEWAY')}
                  </a>
                </HelpLink>
              )}
            </HelpCard>
          )}
          {!!hasClusterModule(cluster, 'whizard-monitoring') && (
            <ProjectRank key={cluster + '/' + namespace} scope={scope} />
          )}
        </aside>
      </OverviewColumns>
    </div>
  );
}

export default function NativeProjectOverview() {
  return (
    <ModalProvider>
      <OverviewContent />
    </ModalProvider>
  );
}
