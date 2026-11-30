/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

interface PodScope {
  workspace?: string;
  cluster?: string;
  namespace?: string;
  podName?: string;
}

export function getNativePodDetailMode(storage?: Pick<Storage, 'getItem'>): boolean {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.sessionStorage : undefined);
    return store?.getItem('ks-console-native-pod-detail-test') === '1';
  } catch {
    return false;
  }
}

export function getPodDetailPaths({ workspace, cluster, namespace, podName }: PodScope) {
  if (!workspace || !cluster || !namespace || !podName) return null;
  const project = `/${workspace}/clusters/${cluster}/projects/${namespace}`;
  const list = `${project}/pods`;
  const detail = `${list}/${podName}`;
  return { project, list, detail, status: `${detail}/resource-status` };
}

export type PodDetailPaths = NonNullable<ReturnType<typeof getPodDetailPaths>>;

export function normalizePodDetailPath(pathname: string, paths: PodDetailPaths) {
  return pathname === paths.detail || pathname === `${paths.detail}/` ? paths.status : pathname;
}

export function matchesPodScope(detail: any, scope: PodScope): boolean {
  return Boolean(
    scope.cluster &&
      scope.namespace &&
      scope.podName &&
      detail?.cluster === scope.cluster &&
      detail?.namespace === scope.namespace &&
      detail?.name === scope.podName &&
      typeof detail.uid === 'string' &&
      detail.uid.length > 0,
  );
}

export function getPodReturnPath(referrer: unknown, paths: PodDetailPaths): string {
  if (
    typeof referrer !== 'string' ||
    !referrer.startsWith(`${paths.project}/`) ||
    referrer === paths.detail ||
    referrer.startsWith(`${paths.detail}/`)
  ) {
    return paths.list;
  }
  try {
    const url = new URL(referrer, 'https://console.invalid');
    return url.pathname === referrer ? referrer : paths.list;
  } catch {
    return paths.list;
  }
}

interface VolumeContainer {
  name: string;
  volumeMounts?: Array<{ name: string; mountPath: string; readOnly?: boolean }>;
}

export function getPodVolumeRows(
  volumes: Array<Record<string, any>> | undefined,
  enriched: Array<Record<string, any>>,
  containers: VolumeContainer[],
  initContainers: VolumeContainer[],
) {
  const allContainers = [
    ...containers.map(container => ({ container, init: false })),
    ...initContainers.map(container => ({ container, init: true })),
  ];
  return (volumes || []).map(volume => {
    const name = volume.name as string;
    const claimName = volume.persistentVolumeClaim?.claimName as string | undefined;
    const type = Object.keys(volume).find(key => key !== 'name') || '-';
    const info = enriched.find(item => item.mountName === name);
    const mounts = allContainers.flatMap(({ container, init }) =>
      (container.volumeMounts || [])
        .filter(mount => mount.name === name)
        .map(mount => ({
          container: container.name,
          init,
          path: mount.mountPath,
          readOnly: !!mount.readOnly,
        })),
    );
    return {
      name,
      type,
      claimName,
      source:
        claimName ||
        volume.configMap?.name ||
        volume.secret?.secretName ||
        volume.hostPath?.path ||
        '-',
      capacity: info?.capacity,
      storageClassName: info?.storageClassName,
      accessMode: info?.accessMode,
      mounts,
    };
  });
}
