/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { useCallback, useRef } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import ConsoleV3AliveEmbed from '../../../../../components/ConsoleV3AliveEmbed';
import { bindConsoleV3DetailHistory, getConsoleV3DetailUrl } from '../../Base/BaseLayout/route';
import { getPodDetailPaths } from '../Detail/nativePodModel';

function ContainerDetailEmbed({ path }: { path: string }) {
  const location = useLocation();
  const unbindRef = useRef<() => void>();
  const unbind = useCallback(() => {
    unbindRef.current?.();
    unbindRef.current = undefined;
  }, []);
  const bind = useCallback(
    (appWindow: Window) => {
      unbind();
      unbindRef.current = bindConsoleV3DetailHistory(window, appWindow, path);
    },
    [path, unbind],
  );
  const url = getConsoleV3DetailUrl({
    host: window.location.host,
    pathname: location.pathname,
    search: location.search,
    hash: location.hash,
  });
  return <ConsoleV3AliveEmbed url={url} afterMount={bind} activated={bind} afterUnmount={unbind} />;
}

function ContainerDetail(): JSX.Element {
  const scope = useParams<'workspace' | 'cluster' | 'namespace' | 'podName' | 'containerName'>();
  const location = useLocation();
  const pod = getPodDetailPaths(scope);
  if (!pod || !scope.containerName) return <></>;
  const path = `${pod.detail}/containers/${scope.containerName}`;
  if (location.pathname === path || location.pathname === path + '/') {
    return (
      <Navigate
        to={{ pathname: path + '/resource-status', search: location.search, hash: location.hash }}
        state={location.state}
        replace
      />
    );
  }
  return <ContainerDetailEmbed key={path} path={path} />;
}

export default ContainerDetail;
