const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// Generated V4 artifacts only. Keep the uncompressed file and the existing
// filename, manifest, and extension ABI. koa-static/koa-send already negotiates
// .gz/.br sidecars and koa-compress supplies Vary and the dynamic fallback.
const dirs = ['dll', 'js', 'css', 'locales', 'entry', 'cluster-overview'];
const hashedAsset = /\.[a-f0-9]{8,}\.(?:dll\.js|js|css|json)$/i;
const minSize = 2048;

function precompressConsoleAssets(dist) {
  const stats = [];
  function visit(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(file);
      } else if (entry.isFile() && hashedAsset.test(entry.name)) {
        const source = fs.readFileSync(file);
        if (source.length < minSize) continue;
        // Spend CPU once at build time instead of on each uncached request.
        // HTTP browsers may only accept gzip; HTTPS browsers can use Brotli.
        const gzip = zlib.gzipSync(source, { level: 9 });
        const brotli = zlib.brotliCompressSync(source, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
        });
        fs.writeFileSync(file + '.gz', gzip);
        fs.writeFileSync(file + '.br', brotli);
        stats.push({
          file: path.relative(dist, file),
          original: source.length,
          gzip: gzip.length,
          brotli: brotli.length,
        });
      }
    }
  }
  for (const dir of dirs) visit(path.join(dist, dir));
  return stats;
}

module.exports = { precompressConsoleAssets };

if (require.main === module) {
  const stats = precompressConsoleAssets(path.resolve('dist'));
  if (!stats.length) throw new Error('No generated V4 assets found for compression');
  console.log(JSON.stringify({ precompressed: stats }));
}
