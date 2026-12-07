import jsYaml from 'js-yaml';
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
