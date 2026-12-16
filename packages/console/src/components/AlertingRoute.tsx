/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React from 'react';
import { Navigate, Outlet, useParams } from 'react-router-dom';
import { permissionStore } from '@ks-console/shared';

interface AlertingRouteProps {
  resource: 'alerts' | 'alert-rules';
  children?: React.ReactElement;
}

// Use the same registered, permission-filtered links as the sidebar. A stale
// bookmark must not mount the V3 page and start querying an unavailable plugin.
export default function AlertingRoute({ resource, children }: AlertingRouteProps) {
  const { cluster, workspace, namespace } = useParams<'cluster' | 'workspace' | 'namespace'>();
  const { getProjectNavs, getClusterNavs } = permissionStore();
  const navs = namespace
    ? getProjectNavs({ cluster, workspace, project: namespace })
    : getClusterNavs(cluster);
  const parent = namespace ? 'monitoring' : 'monitoring-alerting';
  const visible = navs.some(nav =>
    nav.children?.some(
      group =>
        group.name === parent &&
        group.children?.some(
          item => item.name === resource && item.clusterModule === 'whizard-alerting',
        ),
    ),
  );

  if (!visible) {
    const scope = namespace
      ? `/${workspace}/clusters/${cluster}/projects/${namespace}`
      : `/clusters/${cluster}`;
    return <Navigate replace to={`${scope}/overview`} />;
  }

  return children ?? <Outlet />;
}
