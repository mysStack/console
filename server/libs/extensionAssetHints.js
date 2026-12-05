/*
 * Only scheduling hints for installed static JS bundles. No response body,
 * session data or authorization result is ever stored or reused.
 */
const MIN_PRELOAD_BYTES = 512 * 1024;
const MAX_RECORDS = 256;

// Match exactly the existing System.import URL. Unknown or unusual bundle
// paths simply retain their original loading behavior.
const extensionModulePath = extension => {
  const { link, resourceVersion } = extension || {};
  if (
    typeof link !== 'string' ||
    link.length > 512 ||
    !/^\/dist\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\.js$/.test(link) ||
    link.split('/').some(part => part === '.' || part === '..') ||
    typeof resourceVersion !== 'string' ||
    !/^[a-zA-Z0-9_.-]{1,128}$/.test(resourceVersion)
  ) {
    return undefined;
  }
  return `/pstatic${link}?resourceVersion=${resourceVersion}`;
};

function createExtensionAssetHints({ limit = MAX_RECORDS, minBytes = MIN_PRELOAD_BYTES } = {}) {
  const known = new Map();

  // Register only URLs provided by this authenticated page's installed-extension
  // response. A different resourceVersion cannot reuse the prior observation.
  function select(extensions) {
    if (!Array.isArray(extensions)) return undefined;
    let largest;
    let largestBytes = minBytes - 1;
    for (const extension of extensions) {
      const url = extensionModulePath(extension);
      if (!url) continue;
      const bytes = known.get(url);
      known.delete(url);
      known.set(url, bytes);
      while (known.size > limit) known.delete(known.keys().next().value);
      if (Number.isFinite(bytes) && bytes > largestBytes) {
        largest = url;
        largestBytes = bytes;
      }
    }
    return largest;
  }

  // Observe original upstream headers before compression; no body buffering
  // and no extra HTTP request. Do not use personalized or partial responses.
  function observe(
    url,
    { status, contentType, contentLength, encoding, range, cacheControl, vary, setCookie },
  ) {
    if (!known.has(url) || status !== 200 || range || setCookie) return;
    if (!/^(application|text)\/(java|ecma)script(?:\s*;|$)/i.test(String(contentType || '')))
      return;
    if (encoding && String(encoding).toLowerCase() !== 'identity') return;
    if (/(?:^|,)\s*(?:private|no-store)(?:\s*[,=]|\s*$)/i.test(String(cacheControl || ''))) return;
    if (
      String(vary || '')
        .split(',')
        .some(v => v.trim() && v.trim().toLowerCase() !== 'accept-encoding')
    )
      return;
    const bytes = Number(contentLength);
    if (Number.isSafeInteger(bytes) && bytes > 0) known.set(url, bytes);
  }

  return { select, observe };
}

const extensionAssetHints = createExtensionAssetHints();
module.exports = { extensionModulePath, createExtensionAssetHints, extensionAssetHints };
