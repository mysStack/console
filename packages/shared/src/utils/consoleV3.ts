/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

/**
 * Build the absolute URL prefix of the embedded V3 console for a project.
 *
 * Every V3 embed appends its route to this value, and `ConsoleV3ResourceList`
 * only mounts when the result contains `/consolev3/`. A bare project path is
 * resolved by Wujie against the host origin, so the V3 embed renders nothing.
 */
export function getConsoleV3UrlPrefix(
  projectPrefix: string,
  host: string = typeof window === 'undefined' ? '' : window.location.host,
): string {
  return `//${host}/consolev3${projectPrefix}`;
}

/**
 * Write the Wujie URL prefix only when it changes.
 *
 * Project BaseLayout and ListLayout both publish `wujieUrlPrefix`. Identical
 * re-writes still wake every ConsoleV3ResourceList subscriber and used to look
 * like a new boot while the ShadowRoot was still empty.
 */
export function assignConsoleV3UrlPrefixIfChanged(
  current: string | undefined,
  next: string,
  setPrefix: (value: string) => void,
): boolean {
  if (current === next) return false;
  setPrefix(next);
  return true;
}
/** Host rollout controls both native Overview and Deployment; per-session
 * overrides preserve an immediate legacy fallback without changing routes. */
export function getNativeDeploymentMode(storage?: Pick<Storage, 'getItem'>): boolean {
  const host = typeof window === 'undefined' ? undefined : window;
  const enabled = host?.globals?.config?.nativeProjectWorkloadPages === true;
  try {
    const override = (storage ?? host?.sessionStorage)?.getItem(
      'ks-console-native-deployment-test',
    );
    if (override === '1') return true;
    if (override === '0') return false;
    return enabled;
  } catch {
    return enabled;
  }
}
