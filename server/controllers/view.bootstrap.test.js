const assert = require('node:assert/strict');
const test = require('node:test');
const { extensionAssetHints, extensionModulePath } = require('../libs/extensionAssetHints');

const user = {
  username: 'fixture-user',
  globalRules: { projects: ['view'] },
  workspaces: ['fixture-workspace'],
};
const config = { multicluster: true, ksVersion: 'v4.1.5', metrics_server: true };
const theme = { title: 'Fixture brand', logo: '/theme/logo.svg', favicon: '/theme/icon.svg' };
const client = { title: 'Console', supportGpuType: ['fixture-gpu'] };
const extensions = [
  {
    name: 'fixture-extension',
    styleLink: '/fixture.css',
    link: '/dist/fixture/index.js',
    resourceVersion: '1',
  },
];
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

function loadView(overrides = {}, utilOverrides = {}) {
  const calls = [];
  const userArgs = [];
  const session = {
    getClusterRole: async () => 'member',
    getKSConfig: async () => config,
    getCurrentUser: async () => user,
    getK8sRuntime: async () => 'containerd',
    getTheme: async () => theme,
    getOAuthInfo: async () => [],
    ...overrides,
  };
  for (const name of Object.keys(session)) {
    const fn = session[name];
    session[name] = (...args) => {
      calls.push(name);
      if (name === 'getCurrentUser') userArgs.push(args);
      return fn(...args);
    };
  }
  const stubs = {
    '../services/session': session,
    '../services/extension': {
      getInstalledExtensions: async () => {
        calls.push('getInstalledExtensions');
        return extensions;
      },
    },
    '../libs/utils': {
      getServerConfig: () => ({ client }),
      getManifest: () => ({ js: ['main.fixture.js'], css: ['main.fixture.css'] }),
      getAuthEntryManifest: () => null,
      getDllManifest: () => ({ fixture: 'dll.fixture.js' }),
      getLocaleManifest: () => ({ zh: 'locale.fixture.json' }),
      getV3Manifest: () => ({ js: ['v3.fixture.js'], css: ['v3.fixture.css'] }),
      getV3LocaleManifest: () => ({ zh: 'v3locale.fixture.json' }),
      getImportMap: () => ({ fixture: '/fixture.js' }),
      isValidReferer: path => typeof path === 'string' && path.startsWith('/projects/'),
      safeBase64: { safeAtob: text => Buffer.from(text, 'base64').toString() },
      getThemeConfig: data => ({
        ...data,
        theme: data,
        defaultTheme: { tabTitle: 'Default brand' },
      }),
      ...utilOverrides,
    },
  };
  const saved = new Map();
  const file = require.resolve('./view');
  try {
    for (const [id, exports] of Object.entries(stubs)) {
      const dependency = require.resolve(id);
      saved.set(dependency, require.cache[dependency]);
      require.cache[dependency] = { id: dependency, filename: dependency, loaded: true, exports };
    }
    delete require.cache[file];
    return { view: require('./view'), calls, userArgs };
  } finally {
    delete require.cache[file];
    for (const [id, value] of saved) {
      if (value) require.cache[id] = value;
      else delete require.cache[id];
    }
  }
}

function context() {
  const rendered = [],
    redirects = [],
    errors = [];
  return {
    path: '/projects/fixture/deployments',
    hostname: 'console.test',
    querystring: '',
    cookies: { get: () => undefined, set: () => {} },
    t: text => text,
    app: { emit: (...args) => errors.push(args) },
    render: async (template, data) => rendered.push({ template, data }),
    redirect: url => redirects.push(url),
    headers: {},
    set(name, value) {
      this.headers[name] = value;
    },
    rendered,
    redirects,
    errors,
  };
}

for (const [handler, template] of [
  ['renderView', 'index'],
  ['renderV3View', 'consolev3'],
]) {
  test(`${handler} starts independent bootstrap reads while configuration is pending`, async () => {
    const gate = deferred();
    const { view, calls, userArgs } = loadView({ getKSConfig: () => gate.promise });
    const ctx = context();
    const pending = view[handler](ctx);
    try {
      await tick();
      for (const name of ['getKSConfig', 'getCurrentUser', 'getK8sRuntime', 'getTheme']) {
        assert.ok(calls.includes(name), `${name} must not wait for the configuration response`);
      }
      if (handler === 'renderView') assert.ok(calls.includes('getInstalledExtensions'));
      assert.equal(ctx.rendered.length, 0, 'the page must still wait for complete bootstrap data');
    } finally {
      gate.resolve(config);
      await pending;
    }
    assert.equal(ctx.rendered[0].template, template);
    const globals = JSON.parse(decodeURIComponent(ctx.rendered[0].data.globals));
    assert.deepEqual(globals.user, user);
    assert.deepEqual(globals.ksConfig, {
      multicluster: true,
      ksVersion: 'v4.1.5',
      metrics_server: false,
    });
    assert.equal(globals.runtime, 'containerd');
    assert.equal(globals.clusterRole, 'member');
    assert.deepEqual(globals.theme, theme);
    assert.equal(globals.useDefaultTheme, false);
    assert.deepEqual(globals.config.supportGpuType, ['fixture-gpu']);
    assert.equal(userArgs[0][0], ctx);
    assert.equal(userArgs[0][1], 'member');
    assert.equal(calls.filter(x => x === 'getTheme').length, 1);
    if (handler === 'renderView') {
      assert.deepEqual(globals.installedExtensions, extensions);
      assert.deepEqual(ctx.rendered[0].data.extStyles, ['/fixture.css']);
    }
  });

  test(`${handler} does not render before the authenticated user and rules are ready`, async () => {
    const gate = deferred();
    const { view } = loadView({ getCurrentUser: () => gate.promise });
    const ctx = context();
    const pending = view[handler](ctx);
    try {
      await tick();
      assert.equal(ctx.rendered.length, 0);
    } finally {
      gate.resolve(user);
      await pending;
    }
    assert.equal(ctx.rendered[0].template, template);
  });

  test(`${handler} preserves login redirects and reuses only this request's theme on auth failure`, async () => {
    const { view, calls } = loadView({
      getCurrentUser: async () => {
        throw { code: 401 };
      },
    });
    const ctx = context();
    await view[handler](ctx);
    assert.deepEqual(ctx.redirects, ['/login?referer=/projects/fixture/deployments']);
    assert.deepEqual(ctx.rendered, []);
    assert.equal(calls.filter(x => x === 'getTheme').length, 1);
  });

  test(`${handler} preserves a backend failure page and its brand`, async () => {
    const { view, calls } = loadView({
      getKSConfig: async () => {
        throw { code: 502 };
      },
    });
    const ctx = context();
    await view[handler](ctx);
    assert.equal(ctx.rendered[0].template, 'error');
    assert.equal(ctx.rendered[0].data.title, 'Fixture brand');
    assert.equal(ctx.rendered[0].data.message, 'Unable to access the backend services');
    assert.equal(calls.filter(x => x === 'getTheme').length, 1);
  });

  test(`${handler} keeps concurrent request themes separate`, async () => {
    const a = deferred(),
      b = deferred();
    const { view, calls } = loadView({ getTheme: ctx => ctx.themeRead });
    const first = context(),
      second = context();
    first.themeRead = a.promise;
    second.themeRead = b.promise;
    const pending = [view[handler](first), view[handler](second)];
    b.resolve({ ...theme, title: 'Second brand' });
    a.resolve({ ...theme, title: 'First brand' });
    await Promise.all(pending);
    assert.equal(
      JSON.parse(decodeURIComponent(first.rendered[0].data.globals)).theme.title,
      'First brand',
    );
    assert.equal(
      JSON.parse(decodeURIComponent(second.rendered[0].data.globals)).theme.title,
      'Second brand',
    );
    assert.equal(calls.filter(x => x === 'getTheme').length, 2);
  });
}

test('renderV3View waits for the embed v3 manifest before rendering consolev3', async () => {
  const gate = deferred();
  const { view } = loadView({}, { getV3Manifest: () => gate.promise });
  const ctx = context();
  const pending = view.renderV3View(ctx);
  try {
    await tick();
    assert.equal(ctx.rendered.length, 0, 'HTML must not use a pending manifest promise');
  } finally {
    gate.resolve({ js: ['embed.main.js'], css: ['embed.main.css'] });
    await pending;
  }
  assert.equal(ctx.rendered[0].template, 'consolev3');
  assert.deepEqual(ctx.rendered[0].data.manifest, {
    js: ['embed.main.js'],
    css: ['embed.main.css'],
  });
});

test('login still fetches its theme when no page bootstrap promise is supplied', async () => {
  const { view, calls } = loadView();
  const ctx = context();
  await view.renderLogin(ctx);
  assert.equal(ctx.rendered[0].template, 'index');
  assert.equal(ctx.rendered[0].data.title, 'Fixture brand');
  assert.equal(calls.filter(x => x === 'getTheme').length, 1);
});

test('login reads OAuth providers and theme concurrently before rendering', async () => {
  const gate = deferred();
  const providers = [{ title: 'Fixture OAuth' }];
  const { view, calls } = loadView({ getOAuthInfo: () => gate.promise });
  const ctx = context();
  const pending = view.renderLogin(ctx);
  try {
    await tick();
    assert.ok(calls.includes('getOAuthInfo'));
    assert.ok(calls.includes('getTheme'));
    assert.equal(ctx.rendered.length, 0);
  } finally {
    gate.resolve(providers);
    await pending;
  }
  assert.equal(calls.filter(x => x === 'getTheme').length, 1);
  assert.deepEqual(
    JSON.parse(decodeURIComponent(ctx.rendered[0].data.globals)).oauthServers,
    providers,
  );
});

test('login uses the dedicated auth entry when its manifest is present', async () => {
  const entry = { js: ['entry/auth.fixture.js'], css: [] };
  const { view, calls } = loadView(
    { getOAuthInfo: async () => [{ title: 'Fixture OAuth' }] },
    {
      getAuthEntryManifest: () => entry,
      getManifest: () => ({ 'main.css': 'main.fixture.css', 'locales-zh': 'locale.fixture.json' }),
    },
  );
  const ctx = context();
  await view.renderLogin(ctx);
  const { template, data } = ctx.rendered[0];
  assert.equal(template, 'auth');
  assert.deepEqual(data.entry, entry);
  assert.equal(data.sharedCss, 'main.fixture.css');
  assert.equal(data.title, 'Fixture brand');
  assert.deepEqual(JSON.parse(decodeURIComponent(data.globals)).oauthServers, [
    { title: 'Fixture OAuth' },
  ]);
  assert.equal(ctx.headers['Cache-Control'], 'no-store');
  assert.ok(ctx.headers['Content-Security-Policy'].includes(data.nonce));
  assert.equal(calls.filter(x => x === 'getTheme').length, 1);
});

test('lightweight auth template preserves the original login canvas before scripts load', () => {
  const { readFileSync } = require('node:fs');
  const { resolve } = require('node:path');
  const source = readFileSync(resolve(__dirname, '../views/auth.html'), 'utf8');
  const head = source.split('</head>')[0];
  assert.match(
    head,
    /html,\s*html body\s*\{[^}]*background-color:\s*#eff4f9;[^}]*color:\s*#242e42;[^}]*line-height:\s*1\.67;[^}]*height:\s*100%;/,
  );
  assert.match(head, /#root\s*\{\s*height:\s*100%;/);
  assert.match(head, /::placeholder\s*\{\s*font-weight:\s*400;/);
});

test('login confirmation uses the same entry and preserves the existing user bootstrap', async () => {
  const { view } = loadView(
    {},
    { getAuthEntryManifest: () => ({ js: ['entry/auth.fixture.js'], css: [] }) },
  );
  const ctx = context();
  ctx.cookies.get = name =>
    name === 'defaultUser' ? Buffer.from('fixture').toString('base64') : 'fixture@example.test';
  await view.renderLoginConfirm(ctx);
  const { template, data } = ctx.rendered[0];
  assert.equal(template, 'auth');
  assert.deepEqual(JSON.parse(decodeURIComponent(data.globals)).user, {
    username: 'fixture',
    email: 'fixture@example.test',
  });
});

test('authenticated index preloads only the learned installed bundle without altering bootstrap globals', async () => {
  const { view } = loadView();
  const first = context();
  await view.renderView(first);
  const url = extensionModulePath(extensions[0]);
  extensionAssetHints.observe(url, {
    status: 200,
    contentType: 'application/javascript',
    contentLength: 800000,
  });
  const second = context();
  await view.renderView(second);
  assert.equal(second.rendered[0].data.extPreload, url);
  assert.deepEqual(
    JSON.parse(decodeURIComponent(second.rendered[0].data.globals)).installedExtensions,
    extensions,
  );
  const { view: anonymousView } = loadView({ getCurrentUser: async () => null });
  const anonymous = context();
  await anonymousView.renderView(anonymous);
  assert.equal(anonymous.rendered[0].data.extPreload, undefined);
});

test('content-only pages select their matching runtime without changing workload embeds', async () => {
  const { view } = loadView();
  for (const [path, overview] of [
    ['/consolev3/clusters/host/overview', true],
    ['/consolev3/clusters/member-a/overview/', true],
    ['/consolev3/dashboard', false],
    ['/consolev3/clusters', true],
    ['/consolev3/clusters/tags', true],
    ['/consolev3/workspaces/dev/gateways/workspace', true],
    ['/consolev3/team/clusters/host/projects/test/custom-monitoring', true],
    ['/consolev3/clusters/host/gateways/cluster', true],
    ['/consolev3/team/clusters/host/projects/test/deployments', false],
    ['/consolev3/clusters/host/projects/demo/overview', false],
  ]) {
    const ctx = context();
    ctx.path = path;
    await view.renderV3View(ctx);
    const { data } = ctx.rendered[0];
    assert.equal(data.bundlePrefix, overview ? '/dist/cluster-overview' : '/dist/v3dist');
    assert.equal(data.manifest.js.includes('v3.fixture.js'), !overview);
    const globals = JSON.parse(decodeURIComponent(data.globals));
    assert.equal(Boolean(globals.localeManifest['locale-zh.json']), overview);
  }
});
