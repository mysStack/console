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
