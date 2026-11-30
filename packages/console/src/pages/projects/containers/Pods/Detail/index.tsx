/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { Suspense, useCallback, useRef } from 'react';
import { Loading } from '@kubed/components';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import ConsoleV3AliveEmbed from '../../../../../components/ConsoleV3AliveEmbed';
import { useV3ContainerLogBridge } from '../../../components/ContainerLogBridge/useV3ContainerLogBridge';
import { bindConsoleV3DetailHistory, getConsoleV3DetailUrl } from '../../Base/BaseLayout/route';
import {
  getNativePodDetailMode,
  getPodDetailPaths,
  normalizePodDetailPath,
  PodDetailPaths,
} from './nativePodModel';

function LegacyPodDetail({ paths }: { paths: PodDetailPaths }): JSX.Element {
  const location = useLocation();
  const { bindContainerLog, modal: containerLogModal } = useV3ContainerLogBridge();
  const unbindContainerLogRef = useRef<() => void>();
  const unbindHistoryRef = useRef<() => void>();
  const url = getConsoleV3DetailUrl({
    host: window.location.host,
    pathname: location.pathname,
    search: location.search,
    hash: location.hash,
  });

  const handleAfterUnmount = useCallback(() => {
    unbindContainerLogRef.current?.();
    unbindContainerLogRef.current = undefined;
    unbindHistoryRef.current?.();
    unbindHistoryRef.current = undefined;
  }, []);
  const handleAfterMount = useCallback(
    (appWindow: Window) => {
      handleAfterUnmount();
      unbindContainerLogRef.current = bindContainerLog(appWindow);
      unbindHistoryRef.current = bindConsoleV3DetailHistory(window, appWindow, paths.detail);
    },
    [bindContainerLog, handleAfterUnmount, paths.detail],
  );

  return (
    <>
      <ConsoleV3AliveEmbed
        width="100%"
        height="100%"
        url={url}
        afterMount={handleAfterMount}
        activated={handleAfterMount}
        afterUnmount={handleAfterUnmount}
      />
      {containerLogModal}
    </>
  );
}

const NativePodDetail = React.lazy(() => import('./NativePodDetail'));

function PodDetail(): JSX.Element {
  const scope = useParams<'workspace' | 'cluster' | 'namespace' | 'podName'>();
  const location = useLocation();
  const paths = getPodDetailPaths(scope);
  if (!paths) return <></>;
  const pathname = normalizePodDetailPath(location.pathname, paths);
  if (pathname !== location.pathname) {
    return (
      <Navigate
        to={{ pathname, search: location.search, hash: location.hash }}
        state={location.state}
        replace
      />
    );
  }

  if (getNativePodDetailMode() && (pathname === paths.status || pathname === paths.status + '/')) {
    return (
      <Suspense fallback={<Loading className="page-loading" />}>
        <NativePodDetail key={paths.detail} paths={paths} />
      </Suspense>
    );
  }
  return <LegacyPodDetail key={paths.detail} paths={paths} />;
}

export default PodDetail;
