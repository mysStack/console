export const defaultRegistryKey = 'secret.kubesphere.io/is-default-class';

interface RegistryMetadata {
  name: string;
  uid: string;
  resourceVersion: string;
  annotations?: Record<string, string>;
}

interface SelectionOperations {
  list: () => Promise<RegistryMetadata[]>;
  mark: (registry: RegistryMetadata, enabled: boolean) => Promise<RegistryMetadata>;
}

const isDefault = (registry: RegistryMetadata) =>
  registry.annotations?.[defaultRegistryKey] === 'true';

// The namespace list is metadata-only and filtered to registry Secrets. Protect
// every write against deletion/recreation and concurrent changes with UID and RV.
export async function selectDefaultRegistry(
  selected: Pick<RegistryMetadata, 'name' | 'uid'>,
  { list, mark }: SelectionOperations,
): Promise<boolean> {
  let promoted: RegistryMetadata | undefined;
  try {
    const before = await list();
    const target = before.find(r => r.uid === selected.uid && r.name === selected.name);
    if (!target) return false;
    const previous = before.filter(r => r.uid !== target.uid && isDefault(r));
    promoted = isDefault(target) ? target : await mark(target, true);

    async function demote(registry: RegistryMetadata) {
      try {
        await mark(registry, false);
      } catch (error) {
        // Another selection may already have cleared this exact object.
        if ((await list()).some(r => r.uid === registry.uid && isDefault(r))) throw error;
      }
    }
    for (const registry of previous) await demote(registry);

    // A newly promoted concurrent choice takes part in a deterministic tie
    // break. Old defaults were removed above, irrespective of creation time.
    const active = (await list()).filter(isDefault);
    if (!active.some(r => r.uid === target.uid)) return false;
    if (active.some(r => r.uid > target.uid)) {
      await demote(promoted);
      return false;
    }
    for (const registry of active.filter(r => r.uid !== target.uid)) await demote(registry);
    return true;
  } catch {
    if (promoted) {
      try {
        if ((await list()).some(r => r.uid !== selected.uid && isDefault(r)))
          await mark(promoted, false);
      } catch {
        // The caller refreshes and reports an unconfirmed selection.
      }
    }
    return false;
  }
}

export async function createDefaultRegistry({
  create,
  ...operations
}: SelectionOperations & { create: () => Promise<RegistryMetadata> }): Promise<boolean> {
  return selectDefaultRegistry(await create(), operations);
}
