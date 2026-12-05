/** One-shot transport overlap for an authenticated cold project landing.
 * This never persists permission data or publishes any rules. The real layout
 * consumes the identical scoped requests and applies parent/child permissions
 * in its usual order. A different user or scope cannot take another's result.
 */
export interface ProjectBootstrapScope {
  userName: string;
  workspace: string;
  cluster: string;
  namespace: string;
}

export type ProjectBootstrapPart = 'project' | 'cluster' | 'workspaceRoles' | 'projectRoles';
type Loaders = Record<ProjectBootstrapPart, () => Promise<unknown>>;
interface Pending {
  promise: Promise<unknown>;
  settledAt?: number;
}

const MAX_PENDING_MS = 8_000;
const MAX_SETTLED_MS = 1_000;

const scopeKey = (scope: ProjectBootstrapScope) =>
  JSON.stringify([scope.userName, scope.workspace, scope.cluster, scope.namespace]);

/** Only a known built-in legacy Deployment detail landing, not a login,
 * extension route, namespace wildcard, or native renderer. */
export function getProjectBootstrapScope(
  pathname: string,
  userName?: string,
  nativeDeployment = false,
): ProjectBootstrapScope | undefined {
  if (!userName || nativeDeployment) return;
  const match =
    /^\/([a-z0-9][a-z0-9.-]*)\/clusters\/([a-z0-9][a-z0-9.-]*)\/projects\/([a-z0-9][a-z0-9.-]*)\/deployments\/[a-z0-9][a-z0-9.-]*(?:\/(?:resource-status|env|monitors|events))?\/?$/.exec(
      pathname,
    );
  if (!match) return;
  return { userName, workspace: match[1], cluster: match[2], namespace: match[3] };
}

export class ProjectScopeBootstrapQueue {
  private record?: { key: string; startedAt: number; parts: Map<ProjectBootstrapPart, Pending> };

  constructor(private readonly now = () => performance.now()) {}

  start(scope: ProjectBootstrapScope, loaders: Loaders): void {
    const key = scopeKey(scope);
    const startedAt = this.now();
    if (this.record?.key === key && startedAt - this.record.startedAt <= MAX_PENDING_MS) return;
    const parts = new Map<ProjectBootstrapPart, Pending>();
    this.record = { key, startedAt, parts };
    for (const part of Object.keys(loaders) as ProjectBootstrapPart[]) {
      const entry: Pending = { promise: Promise.resolve().then(loaders[part]) };
      // Track failures without an unhandled rejection. If taken, the original
      // query still receives the error and does not treat it as authorization.
      void entry.promise.then(
        () => {
          entry.settledAt = this.now();
        },
        () => {
          entry.settledAt = this.now();
        },
      );
      parts.set(part, entry);
    }
  }

  take<T>(
    scope: ProjectBootstrapScope,
    part: ProjectBootstrapPart,
    fallback: () => Promise<T>,
  ): Promise<T> {
    const record = this.record;
    if (record && record.key !== scopeKey(scope)) {
      this.clear();
      return fallback();
    }
    const entry = record?.parts.get(part);
    if (!record || !entry) return fallback();
    record.parts.delete(part); // A new layout/refresh always makes a fresh request.
    const now = this.now();
    if (
      now < record.startedAt ||
      now - record.startedAt > MAX_PENDING_MS ||
      (entry.settledAt !== undefined && now - entry.settledAt > MAX_SETTLED_MS)
    ) {
      return fallback();
    }
    return entry.promise as Promise<T>;
  }

  clear(): void {
    this.record = undefined;
  }
}

export const projectScopeBootstrap = new ProjectScopeBootstrapQueue();
