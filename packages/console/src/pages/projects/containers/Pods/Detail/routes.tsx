/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { Suspense } from 'react';
import { Loading } from '@kubed/components';
import { Navigate } from 'react-router-dom';

const NativePodResourceStatus = React.lazy(() =>
  import('./NativePodDetail').then(module => ({ default: module.NativePodResourceStatus })),
);

export default [
  {
    index: true,
    element: <Navigate to="resource-status" replace />,
  },
  {
    path: 'resource-status',
    element: (
      <Suspense fallback={<Loading className="page-loading" />}>
        <NativePodResourceStatus />
      </Suspense>
    ),
  },
  {
    path: 'schedule',
    element: <></>,
  },
  {
    path: 'metadata',
    element: <></>,
  },
  {
    path: 'monitors',
    element: <></>,
  },
  {
    path: 'env',
    element: <></>,
  },
  {
    path: 'events',
    element: <></>,
  },
];
