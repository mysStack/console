export interface ScopedContainerEnvironment {
  name: string;
  type: 'init' | 'work';
  env: Record<string, any>[];
  envFrom: unknown[];
}

export function getNativeDeploymentContainers(
  detail: Record<string, any>,
): ScopedContainerEnvironment[] {
  const origin = detail?._originData || detail;
  const spec = origin?.spec?.template?.spec;
  const groups = [
    { type: 'init' as const, containers: spec?.initContainers ?? detail?.initContainers },
    { type: 'work' as const, containers: spec?.containers ?? detail?.containers },
  ];
  return groups.flatMap(({ type, containers }) =>
    (Array.isArray(containers) ? containers : [])
      .filter(item => typeof item?.name === 'string' && item.name)
      .map(item => ({
        name: item.name,
        type,
        env: Array.isArray(item.env) ? item.env : [],
        envFrom: Array.isArray(item.envFrom) ? item.envFrom : [],
      })),
  );
}

export const SECRET_MASK = '******';

export function isMaskedEnvironmentName(name: string) {
  return /password|secret/i.test(name);
}

export function getExplicitConfigMapTargets(env: Record<string, any>[]) {
  return Array.from(
    new Set(
      env
        .map(item => item.valueFrom?.configMapKeyRef?.name)
        .filter((name): name is string => typeof name === 'string' && !!name),
    ),
  ).sort();
}

export function getNativeExplicitEnvironmentRows(
  env: Record<string, any>[],
  configMaps: ReadonlyMap<string, Record<string, unknown>>,
) {
  return env.flatMap(item => {
    if (typeof item?.name !== 'string' || !item.name) return [];
    const name = item.name;
    if (isMaskedEnvironmentName(name) || item.valueFrom?.secretKeyRef) {
      return [{ name, value: SECRET_MASK }];
    }
    if (item.valueFrom?.configMapKeyRef) {
      const ref = item.valueFrom.configMapKeyRef;
      const data = configMaps.get(ref.name);
      const value =
        data && Object.prototype.hasOwnProperty.call(data, ref.key) ? data[ref.key] : undefined;
      return [{ name, value: typeof value === 'string' ? value : '—' }];
    }
    // Preserve explicit valueFrom rows even if the current Pod-specific value
    // cannot be known from a workload template. Never fabricate a resolved value.
    if (item.valueFrom?.fieldRef)
      return [{ name, value: item.valueFrom.fieldRef.fieldPath || '—' }];
    if (item.valueFrom?.resourceFieldRef)
      return [{ name, value: item.valueFrom.resourceFieldRef.resource || '—' }];
    if (item.valueFrom) return [{ name, value: '—' }];
    return [{ name, value: typeof item.value === 'string' ? item.value : '' }];
  });
}
