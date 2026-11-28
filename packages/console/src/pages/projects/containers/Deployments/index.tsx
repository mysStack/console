/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { Suspense } from 'react';
import { Loading } from '@kubed/components';
import { useParams } from 'react-router-dom';
import { getNativeDeploymentMode } from '@ks-console/shared';
import { getNativeDeploymentPaths } from './nativeDeploymentModel';
import ConsoleV3ResourceList from '../../../../components/ConsoleV3ResourceList';
import { useCacheStore as useStore } from '@ks-console/shared';

const NativeDeploymentList = React.lazy(() => import('./NativeDeploymentList'));

function Deployments(): JSX.Element {
  const [wujieUrlPrefix] = useStore<string>('wujieUrlPrefix');

  const scope = useParams<'workspace' | 'cluster' | 'namespace'>();
  const paths = getNativeDeploymentPaths(scope);
  if (getNativeDeploymentMode() && paths) {
    return (
      <Suspense fallback={<Loading className="page-loading" />}>
        <NativeDeploymentList key={paths.list} />
      </Suspense>
    );
  }
  return <ConsoleV3ResourceList resource="deployments" url={`${wujieUrlPrefix}/deployments`} />;
}

export default Deployments;
