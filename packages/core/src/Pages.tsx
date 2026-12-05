/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import { Loading } from '@kubed/components';
import {
  apis,
  clusterStore,
  getNativeDeploymentMode,
  getProjectBootstrapScope,
  projectScopeBootstrap,
  projectStore,
} from '@ks-console/shared';
import React, { useEffect, useMemo, useState } from 'react';
import type { RouteObject } from 'react-router-dom';
import { matchRoutes, Navigate, useLocation, useRoutes } from 'react-router-dom';

import BaseLayout from './components/Layouts/BaseLayout';
import { sessionRoutes } from './containers/Session/routes';
import { errorRoutes } from './containers/Errors/routes';
import { NotFound } from './containers/Errors/404';
import extensionsRoutes from './containers/Extensions/routes';
import marketplaceRoutes from './containers/Marketplace/routes';
import { routes as supportRoutes } from './containers/Support';
import { registerRemoteExtensions } from './utils/extensions.remote';

const homePage = globals.config.homePage || '/dashboard';
let registration: Promise<unknown> | undefined;

function consoleRoutes(extensionsReady: boolean): RouteObject[] {
  const index: RouteObject = { index: true, element: <Navigate to={homePage} replace /> };
  const loading = <Loading className="page-loading" />;
  const dashboard = globals.context.routes.find(route => route.path === '/dashboard');
  if (
    !extensionsReady &&
    !(
      globals.user?.username &&
      homePage === '/dashboard' &&
      React.isValidElement(dashboard?.element)
    )
  ) {
    return [...sessionRoutes, { path: '*', element: loading }];
  }

  // Only the authenticated built-in dashboard can render before remote routes,
  // menus and translations have registered. Other URLs retain their location.
  const children: RouteObject[] = extensionsReady
    ? [
        ...globals.context.routes,
        ...extensionsRoutes,
        ...marketplaceRoutes,
        ...supportRoutes,
        ...errorRoutes,
        index,
        { path: '*', element: <NotFound /> },
      ]
    : [index, { ...dashboard, element: React.cloneElement(dashboard!.element) }];

  return [
    { path: '/', element: <BaseLayout extensionsReady={extensionsReady} />, children },
    ...sessionRoutes,
    ...(!extensionsReady ? [{ path: '*', element: loading }] : []),
  ];
}

export default function Pages() {
  const location = useLocation();
  const sessionPage = !!matchRoutes(sessionRoutes, location);
  const [extensionsReady, setExtensionsReady] = useState(false);

  // Overlap the authenticated landing's independent GETs with extension
  // registration; do not render a route or apply permissions early.
  useEffect(() => {
    if (extensionsReady) return;
    const scope = getProjectBootstrapScope(
      location.pathname,
      globals.user?.username,
      getNativeDeploymentMode(),
    );
    if (!scope) {
      projectScopeBootstrap.clear();
      return;
    }
    const { cluster, namespace, workspace, userName } = scope;
    const currentUser =
      <T,>(load: () => Promise<T>) =>
      () => {
        if (globals.user?.username !== userName) {
          return Promise.reject(new Error('Project bootstrap user changed'));
        }
        return load();
      };
    projectScopeBootstrap.start(scope, {
      project: currentUser(() => projectStore.fetchDetail({ cluster, workspace, name: namespace })),
      cluster: currentUser(() => clusterStore.fetchDetail({ name: cluster })),
      workspaceRoles: currentUser(() => apis.fetchRoleTemplates({ workspace, name: userName })),
      projectRoles: currentUser(() =>
        apis.fetchRoleTemplates({ cluster, workspace, namespace, name: userName }),
      ),
    });
  }, [location.pathname, extensionsReady]);

  useEffect(() => {
    if (sessionPage) return;
    let mounted = true;
    registration ??= Promise.resolve().then(registerRemoteExtensions);
    const finish = () => {
      if (mounted) setExtensionsReady(true);
    };
    registration.then(finish, finish);
    return () => {
      mounted = false;
    };
  }, [sessionPage]);

  const routes = useMemo(() => consoleRoutes(extensionsReady), [extensionsReady]);
  return useRoutes(routes);
}
