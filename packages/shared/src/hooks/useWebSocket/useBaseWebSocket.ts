/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import { useState, useRef, useEffect } from 'react';
import { stringify } from 'qs';

import type { WebSocketClientOptions } from '../../utils';
import { WebSocketClient, urlHelper } from '../../utils';
import { connectRetainableWatch } from './retainableWatch';
import type { WatchRetention } from './retainableWatch';

const { getWebSocketProtocol, getClusterUrl } = urlHelper;

interface UseBaseWebSocketOptions<T> extends WebSocketClientOptions<T> {
  url: string;
  params?: any;
  enabled?: boolean;
  retainConnection?: WatchRetention;
}

export type { UseBaseWebSocketOptions };

export function useBaseWebSocket<T>({
  url,
  params,
  enabled = true,
  retainConnection,
  ...websocketClientOptions
}: UseBaseWebSocketOptions<T>) {
  const protocol = getWebSocketProtocol(window.location.protocol);
  const { host } = window.location;
  const pathname = getClusterUrl(`/${url}`);

  const [message, setMessage] = useState<T>();

  const { onMessage, ...rest } = websocketClientOptions;

  const query = stringify(params, {
    addQueryPrefix: true,
  });
  const finalUrl = `${protocol}://${host}${pathname}${query}`;

  const websocketRef = useRef<WebSocketClient<T>>();

  useEffect(() => {
    if (!enabled) return;
    const options: WebSocketClientOptions<T> = {
      ...rest,
      onMessage: (data, ev) => {
        setMessage(data);
        onMessage?.(data, ev);
      },
    };
    if (retainConnection) {
      const watch = connectRetainableWatch(finalUrl, options, retainConnection);
      websocketRef.current = watch.socket;
      return watch.release;
    }
    const socket = new WebSocketClient<T>(finalUrl, options);
    websocketRef.current = socket;
    return () => socket.close(true);
  }, [enabled, finalUrl, retainConnection?.key]);

  return { websocketClient: websocketRef.current, message };
}
