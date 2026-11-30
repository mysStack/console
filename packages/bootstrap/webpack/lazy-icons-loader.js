/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

// The generated @kubed/icons CommonJS barrel exposes each icon through a
// getter, but initializes every imported module before any getter is read.
// Keep the original getters and defer each import to its first use.
module.exports = function (source) {
  const declarations = /var ([_$\w]+)=_interopRequireDefault\(require\(("(?:\.\/)[^"]+")\)\);/g;
  const getters =
    /(Object\.defineProperty\(exports,"[^"]+",\{enumerable:true,get:function get\(\)\{return )([_$\w]+)(\["default"\]\}\}\);)/g;
  const expectedShell =
    '"use strict";Object.defineProperty(exports,"__esModule",{value:true});' +
    'function _interopRequireDefault(e){return e&&e.__esModule?e:{"default":e}}';

  // Only handle the known generated structure. If the dependency changes,
  // leave its original initialization semantics intact.
  if (source.replace(declarations, '').replace(getters, '').trim() !== expectedShell) {
    return source;
  }

  const imports = new Map();
  const deferred = source.replace(declarations, (_, binding, request) => {
    imports.set(binding, request);
    return `var ${binding};`;
  });
  const used = new Set();
  const transformed = deferred.replace(getters, (original, prefix, binding, suffix) => {
    const request = imports.get(binding);
    if (!request) return original;
    used.add(binding);
    return `${prefix}(${binding}||(${binding}=_interopRequireDefault(require(${request}))))${suffix}`;
  });
  if (!imports.size || used.size !== imports.size) {
    return source;
  }
  return transformed;
};
