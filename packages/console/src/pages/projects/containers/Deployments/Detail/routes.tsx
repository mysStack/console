/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { Suspense } from 'react';
import { Loading } from '@kubed/components';
import { Navigate } from 'react-router-dom';

const ResourceStatus = React.lazy(
  () => import('../../ApplicationWorkloads/Workloads/Deployments/Detail/ResourceStatus'),
);
const RevisionControl = React.lazy(
  () => import('../../ApplicationWorkloads/Workloads/Deployments/Detail/RevisionControl'),
);
const Metadata = React.lazy(
  () => import('../../ApplicationWorkloads/Workloads/Deployments/Detail/Metadata'),
);
const Monitorings = React.lazy(
  () => import('../../ApplicationWorkloads/Workloads/Deployments/Detail/Monitoring'),
);
const EnvVariables = React.lazy(
  () => import('../../ApplicationWorkloads/Workloads/Deployments/Detail/EnvVariables'),
);
const Events = React.lazy(
  () => import('../../ApplicationWorkloads/Workloads/Deployments/Detail/Events'),
);

// The legacy V3 detail does not render an Outlet. These lazy tabs are only
// mounted by the opt-in native detail and do not add legacy-route execution.
const nativeTab = (element: React.ReactNode) => (
  <Suspense fallback={<Loading className="page-loading" />}>{element}</Suspense>
);

export default [
  { index: true, element: <Navigate to="resource-status" replace /> },
  { path: 'resource-status', element: nativeTab(<ResourceStatus />) },
  { path: 'revision-control', element: nativeTab(<RevisionControl />) },
  { path: 'metadata', element: nativeTab(<Metadata />) },
  { path: 'monitors', element: nativeTab(<Monitorings store="DeploymentDetailProps" />) },
  { path: 'env', element: nativeTab(<EnvVariables />) },
  { path: 'events', element: nativeTab(<Events />) },
];
