/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

const fs = require('fs');
const path = require('path');
const manifest = require('../assets/v3dist/manifest.json');
const locales = require('../assets/v3dist/manifest.locale.json');

// The split Embed has a different webpack runtime and a standalone cluster layout.
// Keep the content-only overview and its lazy tools in a separate asset directory.
module.exports = function clusterOverviewAssets(assetRoot) {
  const context = path.join(assetRoot, 'v3dist');
  const entries = [
    'main',
    'vendor',
    'common',
    'clusters',
    'projects',
    'workspaces',
    'actions',
    'terminal',
    'react-ace',
  ];
  const files = new Set(
    entries.flatMap(name => ['js', 'css'].map(ext => manifest[name + '.' + ext])).filter(Boolean),
  );
  for (const [key, file] of Object.entries(locales)) {
    if (key.endsWith('.json')) files.add(file);
  }

  return {
    context,
    from: '**/*',
    to: 'cluster-overview/[path][name][ext]',
    filter(file) {
      const name = path.relative(context, file).split(path.sep).join('/');
      // The editor loads its language modes and workers by content hash.
      return (
        files.has(name) ||
        name.startsWith('assets/') ||
        /^(?:[a-f0-9]{32}|1[789]\.[a-f0-9]+)\.js$/.test(name)
      );
    },
    info: { minimized: true },
    transform(content, file) {
      if (!/\.(?:js|css)$/.test(file)) return content;
      return content
        .toString()
        .replace(/\bdist\/v3dist\//g, 'dist/cluster-overview/')
        .replace(/(["'(])\/assets\/([\w./-]+)/g, (original, quote, name) =>
          fs.existsSync(path.join(context, 'assets', name))
            ? quote + '/dist/cluster-overview/assets/' + name
            : original,
        );
    },
  };
};
