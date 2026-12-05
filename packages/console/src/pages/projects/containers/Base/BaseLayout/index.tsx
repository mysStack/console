/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { useEffect, useRef } from 'react';
import { set } from 'lodash';
import { useCacheStore as useStore } from '@ks-console/shared';
import { Loading } from '@kubed/components';
import { useQueries, useQuery } from 'react-query';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import {
  apis,
  assignConsoleV3UrlPrefixIfChanged,
  ClusterDetail,
  clusterStore,
  getConsoleV3UrlPrefix,
  projectStore,
  projectScopeBootstrap,
} from '@ks-console/shared';

const { fetchDetail: fetchProjectDetail } = projectStore;
const { fetchDetail: fetchClusterDetail } = clusterStore;

function BaseLayout(): JSX.Element {
  const navigate = useNavigate();
  const userName = globals.user.username;
  const { cluster, namespace, workspace } = useParams<'workspace' | 'namespace' | 'cluster'>();
  const [wujieUrlPrefix, setUrlPrefix] = useStore<string>('wujieUrlPrefix');
  const setUrlPrefixStable = useRef(setUrlPrefix).current;
  const wujieUrlPrefixRef = useRef(wujieUrlPrefix);
  wujieUrlPrefixRef.current = wujieUrlPrefix;
  const [, setProject] = useStore<any>('project');
  const [, setCluster] = useStore<ClusterDetail>('cluster');
  const scope = {
    userName,
    cluster: cluster || '',
    namespace: namespace || '',
    workspace: workspace || '',
  };
  const [projectResult, clusterResult, workspaceRuleResult] = useQueries([
    {
      queryKey: ['project', 'detail', cluster, namespace, workspace],
      queryFn: () =>
        projectScopeBootstrap.take(scope, 'project', () =>
          fetchProjectDetail({ cluster, workspace, name: namespace }),
        ),
      onSuccess: setProject,
      enabled: !!cluster && !!namespace && !!workspace,
    },
    {
      queryKey: ['cluster', 'detail', cluster],
      queryFn: () =>
        projectScopeBootstrap.take(scope, 'cluster', () => fetchClusterDetail({ name: cluster })),
      onSuccess: setCluster,
      enabled: !!cluster,
    },
    {
      queryKey: ['workspaceRule', userName, workspace],
      queryFn: async () => {
        const roleTemplates = await projectScopeBootstrap.take(scope, 'workspaceRoles', () =>
          apis.fetchRoleTemplates({ workspace, name: userName }),
        );
        if (globals.user?.username !== userName) throw new Error('Project bootstrap user changed');
        return apis.applyRoleTemplates({ workspace, name: userName }, roleTemplates);
      },
      enabled: !!workspace,
    },
  ]);
  const holeRules = useQuery(
    ['holeRules', userName, cluster, workspace, namespace],
    async () => {
      const roleTemplates = await projectScopeBootstrap.take(scope, 'projectRoles', () =>
        apis.fetchRoleTemplates({ cluster, workspace, namespace, name: userName }),
      );
      if (globals.user?.username !== userName) throw new Error('Project bootstrap user changed');
      return apis.applyRoleTemplates(
        { cluster, workspace, namespace, name: userName },
        roleTemplates,
      );
    },
    {
      enabled: projectResult.isSuccess && clusterResult.isSuccess && workspaceRuleResult.isSuccess,
      onSuccess: () => {
        set(globals, `clusterConfig.${cluster}`, clusterResult.data?.configz);
        // TODO: cache history
        // globals.app.cacheHistory(this.props.match.url, {
        //   type: 'Project',
        //   ...pick(this.store.detail, ['name', 'aliasName']),
        //   cluster: pick(this.clusterStore.detail, ['name', 'aliasName', 'group', 'provider']),
        // });
      },
    },
  );

  useEffect(() => {
    const basePrefix = `/${workspace}/clusters/${cluster}/projects/${namespace}`;
    // Detail routes mount outside ProjectListLayout, so this layout is the only
    // writer of the prefix for them. It must emit the same absolute value, or a
    // layout remount writes the bare path and every V3 embed stays unmounted.
    // Skip identical writes: BaseLayout and ListLayout both publish this store.
    assignConsoleV3UrlPrefixIfChanged(
      wujieUrlPrefixRef.current,
      getConsoleV3UrlPrefix(basePrefix),
      setUrlPrefixStable,
    );
  }, [cluster, namespace, setUrlPrefixStable, workspace]);

  if (
    projectResult.isLoading ||
    clusterResult.isLoading ||
    workspaceRuleResult.isLoading ||
    holeRules.isLoading
  ) {
    return <Loading className="page-loading" />;
  }

  if (!projectResult.data?.name) {
    navigate('/404');
    return <></>;
  }

  return <Outlet />;
}

export default BaseLayout;
