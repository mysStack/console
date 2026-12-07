// Only the late immutable chunks observed on the editor critical path.
// The main entry and its locale still load normally, and no V3 runtime is started here.
const PREFIX = '/dist/v3dist/';
const EDITOR_ASSET_KEYS = [
  'vendor.js',
  'common.js',
  'common.css',
  'actions.js',
  'actions.css',
] as const;

export function getEditorAssetPaths(manifest: unknown): string[] {
  if (!manifest || typeof manifest !== 'object') return [];
  const entries = manifest as Record<string, unknown>;
  const paths: string[] = [];
  for (const key of EDITOR_ASSET_KEYS) {
    const file = entries[key];
    const suffix = key.endsWith('.css') ? '.css' : '.js';
    if (
      typeof file === 'string' &&
      /^[A-Za-z0-9_.-]+\.[a-f0-9]{8,}\.(js|css)$/.test(file) &&
      file.endsWith(suffix)
    ) {
      paths.push(PREFIX + file);
    }
  }
  return [...new Set(paths)];
}

export function createEditorAssetPrefetch(fetcher: typeof fetch = fetch) {
  let pending: Promise<boolean> | undefined;
  return () => {
    if (pending) return pending;
    const result = (async () => {
      const response = await fetcher(PREFIX + 'manifest.json');
      if (!response.ok) return false;
      const paths = getEditorAssetPaths(await response.json());
      if (paths.length !== EDITOR_ASSET_KEYS.length) return false;
      const loads = await Promise.allSettled(
        paths.map(async path => {
          const asset = await fetcher(path);
          if (!asset.ok) return false;
          // Drain the response into the browser cache; never evaluate these files.
          await asset.arrayBuffer();
          return true;
        }),
      );
      return loads.every(load => load.status === 'fulfilled' && load.value);
    })().catch(() => false);
    pending = result;
    void result.then(ok => {
      if (!ok && pending === result) pending = undefined;
    });
    return result;
  };
}

export const prefetchEditorAssets = createEditorAssetPrefetch();
