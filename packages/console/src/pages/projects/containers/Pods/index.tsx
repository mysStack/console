/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { Suspense } from 'react';
import { Loading } from '@kubed/components';
import { useParams } from 'react-router-dom';
import ConsoleV3ResourceList from '../../../../components/ConsoleV3ResourceList';
import { useCacheStore as useStore } from '@ks-console/shared';
import { nativeProjectPageEnabled } from '../../nativeProjectPage';

const NativePodList = React.lazy(() => import('./NativePodList'));

function Pods(): JSX.Element {
  const [wujieUrlPrefix] = useStore<string>('wujieUrlPrefix');

  const { workspace, cluster, namespace } = useParams<'workspace' | 'cluster' | 'namespace'>();
  if (workspace && cluster && namespace && nativeProjectPageEnabled('pod-list')) {
    return (
      <Suspense fallback={<Loading className="page-loading" />}>
        <NativePodList
          key={`${workspace}/${cluster}/${namespace}`}
          scope={{ workspace, cluster, namespace }}
        />
      </Suspense>
    );
  }
  return <ConsoleV3ResourceList resource="pods" url={`${wujieUrlPrefix}/pods`} />;
}

export default Pods;
