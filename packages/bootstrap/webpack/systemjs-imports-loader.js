/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

const { getOptions } = require('loader-utils');
const { validate } = require('schema-utils');

const schema = {
  type: 'object',
  properties: {
    importsMap: {
      type: 'object',
    },
  },
};

module.exports = function (source) {
  const options = getOptions(this);
  validate(schema, options, 'SystemImport Loader');

  const importsStr = Object.entries(options.importsMap).map(([key, value]) => {
    if (key === 'react') {
      return `System.set("${value}", { default: require("${key}"), ...require("${key}"), })`;
    }
    if (key === '@kubed/icons') {
      // System.set normally copies export values eagerly. Pass a module
      // namespace with the original getters so plugins only load icons they use.
      return `System.set("${value}", (() => {
        const icons = require("${key}");
        const namespace = Object.create(null);
        for (const name of Object.keys(icons)) {
          Object.defineProperty(namespace, name, {
            enumerable: true,
            get: () => icons[name],
          });
        }
        Object.defineProperty(namespace, Symbol.toStringTag, { value: "Module" });
        return namespace;
      })())`;
    }
    return `System.set("${value}", require("${key}"))`;
  });

  const callback = this.async();
  callback(null, source + '\n\n' + importsStr + '\n\n');
};
