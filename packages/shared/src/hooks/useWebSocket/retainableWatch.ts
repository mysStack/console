/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import { WebSocketClient } from '../../utils/websocket.client';
import type { WebSocketClientOptions } from '../../utils/websocket.client';

export interface WatchRetention {
  key: string;
  canRetain: () => boolean;
  onResume: () => void;
}

interface WatchConnection<T> {
  key: string;
  socket: WebSocketClient<T>;
  listeners?: WebSocketClientOptions<T>;
  timer?: ReturnType<typeof setTimeout>;
}

const RETENTION_MS = 15000;
let retained: WatchConnection<any> | undefined;

function closeRetainedWatch(connection: WatchConnection<any>) {
  if (retained !== connection) return;
  retained = undefined;
  if (connection.timer) clearTimeout(connection.timer);
  connection.socket.close(true);
}

function openWatch<T>(url: string, key: string, options: WebSocketClientOptions<T>) {
  const connection: WatchConnection<T> = {
    key,
    listeners: options,
    socket: new WebSocketClient<T>(url, {
      ...options,
      onOpen: event => connection.listeners?.onOpen?.(event),
      onMessage: (data, event) => connection.listeners?.onMessage?.(data, event),
      onError: event => {
        if (!connection.listeners) closeRetainedWatch(connection);
        connection.listeners?.onError?.(event);
      },
      onClose: event => {
        if (!connection.listeners) closeRetainedWatch(connection);
        connection.listeners?.onClose?.(event);
      },
    }),
  };
  return connection;
}

export function connectRetainableWatch<T>(
  url: string,
  options: WebSocketClientOptions<T>,
  { key, canRetain, onResume }: WatchRetention,
) {
  let connection: WatchConnection<T>;
  if (
    retained?.key === key &&
    retained.socket.url === url &&
    retained.socket.client?.readyState === WebSocket.OPEN
  ) {
    connection = retained;
    retained = undefined;
    if (connection.timer) clearTimeout(connection.timer);
    connection.listeners = options;
    // The original subscription stays live, so take a fresh list after the detail visit.
    onResume();
  } else {
    if (retained) closeRetainedWatch(retained);
    connection = openWatch(url, key, options);
  }

  return {
    socket: connection.socket,
    release() {
      connection.listeners = undefined;
      if (!canRetain() || connection.socket.client?.readyState !== WebSocket.OPEN) {
        connection.socket.close(true);
        return;
      }
      if (retained) closeRetainedWatch(retained);
      retained = connection;
      connection.timer = setTimeout(() => closeRetainedWatch(connection), RETENTION_MS);
    },
  };
}
