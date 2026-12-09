export function dataKeyError(
  key: string,
  data: Record<string, unknown>,
  originalKey?: string,
  reservedKey?: string,
): string | undefined {
  if (!/^[\w.\-]{1,253}$/.test(key) || key === '.' || key.startsWith('..')) {
    return 'CONFIG_DATA_KEY_RULE';
  }
  if (
    key === reservedKey ||
    (originalKey !== key && Object.prototype.hasOwnProperty.call(data, key))
  ) {
    return 'KEY_EXIST_DESC';
  }
}
