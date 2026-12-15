import jsYaml from 'js-yaml';
import isEqual from 'lodash/isEqual';
interface Scope {
  workspace?: string;
  cluster?: string;
  namespace?: string;
  name?: string;
}

export function getNativeDeploymentPaths(scope: Scope) {
  const { workspace, cluster, namespace, name } = scope;
  if (!workspace || !cluster || !namespace) return null;
  const list = `/${workspace}/clusters/${cluster}/projects/${namespace}/deployments`;
  return { list, detail: name ? `${list}/${name}` : list };
}

/** Never mount child views with a previously visited workload's cached detail. */
export function matchesDeploymentScope(detail: any, scope: Scope): boolean {
  return Boolean(
    scope.cluster &&
      scope.namespace &&
      scope.name &&
      detail?.cluster === scope.cluster &&
      detail?.namespace === scope.namespace &&
      detail?.name === scope.name,
  );
}

export function parseScopedDeploymentYaml(
  value: string,
  scope: Pick<Scope, 'namespace' | 'name'>,
): Record<string, any> {
  const data = jsYaml.load(value) as any;
  if (
    !scope.namespace ||
    !scope.name ||
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    data.kind !== 'Deployment' ||
    data.metadata?.namespace !== scope.namespace ||
    data.metadata?.name !== scope.name
  ) {
    throw new Error('Deployment YAML does not match selected resource');
  }
  return data;
}

/** The resource API filters applications by the same label as the V3 workload list. */
export function getDeploymentListRequestParams(params: Record<string, any>) {
  const { app, ...rest } = params;
  if (!app) return rest;
  return {
    ...rest,
    labelSelector: [rest.labelSelector, `app.kubernetes.io/name=${app}`].filter(Boolean).join(','),
  };
}

/** A list referrer may preserve its filters, but never redirect into a different scope. */
export function getNativeDeploymentReturnPath(listPath: string, candidate: unknown) {
  if (typeof candidate !== 'string') return listPath;
  const [pathname] = candidate.split('?');
  return pathname === listPath && !candidate.includes('#') ? candidate : listPath;
}

interface DeploymentPage {
  items: { metadata?: { uid?: string } }[];
  [key: string]: unknown;
}

/** Keep the displayed order when the API returns the exact same page with tied rows reordered. */
export function isSameDeploymentPage(previous: unknown, current: unknown): boolean {
  if (!previous || !current || typeof previous !== 'object' || typeof current !== 'object') {
    return false;
  }

  const { items: previousItems, ...previousMetadata } = previous as DeploymentPage;
  const { items: currentItems, ...currentMetadata } = current as DeploymentPage;
  if (
    !Array.isArray(previousItems) ||
    !Array.isArray(currentItems) ||
    previousItems.length !== currentItems.length ||
    !isEqual(previousMetadata, currentMetadata)
  ) {
    return false;
  }

  const previousByUid = new Map(previousItems.map(item => [item?.metadata?.uid, item]));
  if (previousByUid.has(undefined) || previousByUid.size !== previousItems.length) {
    return false;
  }

  return currentItems.every(item => {
    const uid = item?.metadata?.uid;
    if (!uid || !isEqual(previousByUid.get(uid), item)) {
      return false;
    }
    return previousByUid.delete(uid);
  });
}
