type DataFields = { data?: Record<string, string> };
type OpenedConfig = { uid: string; resourceVersion: string; _originData: DataFields };

export function configDataPatch(opened: OpenedConfig, edited: DataFields) {
  const original = opened._originData.data ?? {};
  const current = edited.data ?? {};
  const removed = Object.keys(original).filter(
    key => !Object.prototype.hasOwnProperty.call(current, key),
  );
  const changed = Object.entries(current).filter(([key, value]) => original[key] !== value);
  return {
    metadata: { uid: opened.uid, resourceVersion: opened.resourceVersion },
    data: Object.fromEntries([...removed.map(key => [key, null]), ...changed]),
  };
}
