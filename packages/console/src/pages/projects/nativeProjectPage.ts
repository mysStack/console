type ProjectPage = 'overview' | 'pod-list' | 'pod-detail';

export function nativeProjectPageEnabled(page: ProjectPage, storage?: Pick<Storage, 'getItem'>) {
  const host = typeof window === 'undefined' ? undefined : window;
  const enabled =
    page === 'overview'
      ? host?.globals?.config?.nativeProjectWorkloadPages === true
      : host?.globals?.config?.nativeProjectPodPages === true;
  try {
    const override = (storage ?? host?.sessionStorage)?.getItem(`ks-console-native-${page}-test`);
    if (override === '1') return true;
    if (override === '0') return false;
    return enabled;
  } catch {
    return enabled;
  }
}
