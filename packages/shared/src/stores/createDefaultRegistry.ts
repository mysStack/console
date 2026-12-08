export const defaultRegistryKey = 'secret.kubesphere.io/is-default-class';

interface RegistryMetadata {
  name: string;
  uid: string;
  resourceVersion: string;
  creationTimestamp: string;
  annotations?: Record<string, string>;
}

interface Operations {
  create: () => Promise<RegistryMetadata>;
  list: () => Promise<RegistryMetadata[]>;
  mark: (registry: RegistryMetadata, enabled: boolean) => Promise<RegistryMetadata>;
}

// A Secret and the previous default are separate Kubernetes objects. Keep the
// previous selection until creation and promotion have both succeeded.
export async function createDefaultRegistry({ create, list, mark }: Operations): Promise<boolean> {
  const created = await create();
  let promoted: RegistryMetadata | undefined;
  try {
    promoted = await mark(created, true);
    // All simultaneous creators use the same ordering, including same-second
    // creations. Patches carry resourceVersion and UID preconditions.
    const defaults = (await list()).filter(
      item => item.annotations?.[defaultRegistryKey] === 'true',
    );
    const newest = defaults.sort(
      (a, b) =>
        b.creationTimestamp.localeCompare(a.creationTimestamp) || b.uid.localeCompare(a.uid),
    )[0];
    if (!newest || newest.uid !== created.uid) {
      if (defaults.some(item => item.uid === created.uid)) await mark(promoted, false);
      return false;
    }
    for (const previous of defaults.slice(1)) await mark(previous, false);
    return true;
  } catch {
    // A failed transfer must not report a failed create or retry the POST.
    if (promoted) {
      try {
        const active = (await list()).filter(
          item => item.annotations?.[defaultRegistryKey] === 'true',
        );
        if (active.some(item => item.uid !== created.uid)) await mark(promoted, false);
      } catch {
        // A permission or concurrent update can prevent confirmation.
      }
    }
    return false;
  }
}
