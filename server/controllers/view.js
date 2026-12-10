/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

const { startsWith, get } = require('lodash');
const { randomBytes } = require('crypto');
const {
  getCurrentUser,
  getKSConfig,
  getK8sRuntime,
  getOAuthInfo,
  getClusterRole,
  getTheme,
} = require('../services/session');

const { getInstalledExtensions } = require('../services/extension');
const { extensionAssetHints } = require('../libs/extensionAssetHints');

const {
  getServerConfig,
  getManifest,
  getAuthEntryManifest,
  getLocaleManifest,
  getImportMap,
  isValidReferer,
  safeBase64,
  getV3Manifest,
  getV3LocaleManifest,
  getThemeConfig,
  getDllManifest,
} = require('../libs/utils');

const { client: clientConfig } = getServerConfig();

const renderIndex = async (ctx, params, themePromise = getTheme(ctx)) => {
  const themeData = await themePromise;
  // eslint-disable-next-line @typescript-eslint/naming-convention
  const _theme = getThemeConfig(themeData);
  const { title, favicon, theme, defaultTheme, logo, background } = _theme;
  const useDefaultTheme = !startsWith(logo, '/theme');

  const manifest = getManifest('main');
  const dllManifest = getDllManifest();
  const localeManifest = getLocaleManifest();
  const importMap = getImportMap();
  const extStyles = params?.installedExtensions
    ?.filter(item => !!item.styleLink)
    .map(ext => ext.styleLink);
  const extPreload =
    !global.MODE_DEV && params?.user?.username
      ? extensionAssetHints.select(params.installedExtensions)
      : undefined;

  await ctx.render('index', {
    manifest,
    dllManifest,
    isDev: global.MODE_DEV,
    title: useDefaultTheme ? defaultTheme?.tabTitle : title,
    favicon,
    background,
    extStyles,
    extPreload,
    hostname: ctx.hostname,
    importMap: JSON.stringify(importMap),
    globals: encodeURIComponent(
      JSON.stringify({
        config: clientConfig,
        manifest,
        localeManifest,
        theme,
        defaultTheme,
        useDefaultTheme,
        ...params,
      }),
    ),
  });
};

const renderAuthentication = async (ctx, params, themePromise = getTheme(ctx)) => {
  const entry = !global.MODE_DEV && getAuthEntryManifest();
  if (!entry) return renderIndex(ctx, params, themePromise);
  const data = getThemeConfig(await themePromise);
  const useDefaultTheme = !startsWith(data.logo, '/theme');
  const nonce = randomBytes(18).toString('base64');
  ctx.set('Cache-Control', 'no-store');
  ctx.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: http: https:",
      "font-src 'self' data:",
      "connect-src 'self' ws: wss:",
      "frame-src 'self'",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; '),
  );
  await ctx.render('auth', {
    title: useDefaultTheme ? data.defaultTheme?.tabTitle : data.title,
    favicon: data.favicon,
    entry,
    nonce,
    sharedCss: getManifest('main')['main.css'],
    globals: encodeURIComponent(
      JSON.stringify({
        config: clientConfig,
        manifest: getManifest('main'),
        localeManifest: getLocaleManifest(),
        theme: data.theme,
        defaultTheme: data.defaultTheme,
        useDefaultTheme,
        ...params,
      }),
    ),
  });
};

const overviewEntry = require('../../packages/bootstrap/assets/v3dist/manifest.json').entrypoints
  .main;
const overviewLocales = require('../../packages/bootstrap/assets/v3dist/manifest.locale.json');

const renderV3Index = async (ctx, params, themePromise = getTheme(ctx)) => {
  const themeData = await themePromise;
  // eslint-disable-next-line @typescript-eslint/naming-convention
  const _theme = getThemeConfig(themeData);
  const { theme, defaultTheme, logo } = _theme;
  const useDefaultTheme = !startsWith(logo, '/theme');

  const useBundledPage =
    /^\/consolev3\/clusters(?:\/tags)?\/?$/.test(ctx.path) ||
    /^\/consolev3\/clusters\/[^/]+\/overview\/?$/.test(ctx.path) ||
    /^\/consolev3\/(?:workspaces\/[^/]+\/gateways|(?:(?:[^/]+\/)?clusters\/[^/]+\/(?:projects\/[^/]+\/)?)(?:gateways|custom-monitoring))(?:\/|$)/.test(
      ctx.path,
    );
  const manifest = useBundledPage ? overviewEntry : await getV3Manifest('main');
  const localeManifest = useBundledPage ? overviewLocales : await getV3LocaleManifest();

  await ctx.render('consolev3', {
    bundlePrefix: useBundledPage ? '/dist/cluster-overview' : '/dist/v3dist',
    manifest,
    isDev: global.MODE_DEV,
    title: clientConfig.title,
    hostname: ctx.hostname,
    globals: encodeURIComponent(
      JSON.stringify({
        config: clientConfig,
        localeManifest,

        theme,
        defaultTheme,
        useDefaultTheme,

        ...params,
      }),
    ),
  });
};

const renderViewErr = async (ctx, err, themePromise = getTheme(ctx)) => {
  const themeData = await themePromise;
  const _theme = getThemeConfig(themeData);
  const { title, favicon, logo, defaultTheme } = _theme;
  const useDefaultTheme = !startsWith(logo, '/theme');

  ctx.app.emit('error', err);
  if (err) {
    if (err.code === 401 || err.code === 403 || err.status === 401) {
      if (isValidReferer(ctx.path)) {
        ctx.redirect(`/login?referer=${ctx.path}`);
      } else {
        ctx.redirect('/login');
      }
    } else if (err.code === 502) {
      await ctx.render('error', {
        title: useDefaultTheme ? defaultTheme?.tabTitle : title,
        favicon,
        message: 'Unable to access the backend services',
      });
    } else if (err.code === 'ETIMEDOUT') {
      await ctx.render('error', {
        title: useDefaultTheme ? defaultTheme?.tabTitle : title,
        favicon,
        message: 'Unable to access the api server',
      });
    } else {
      await ctx.render('error', {
        title: useDefaultTheme ? defaultTheme?.tabTitle : title,
        favicon,
        t: ctx.t.bind(ctx),
        message: '',
      });
      ctx.app.emit('error', err);
    }
  } else {
    await ctx.render('error', {
      title: useDefaultTheme ? defaultTheme?.tabTitle : title,
      favicon,
      t: ctx.t.bind(ctx),
    });
  }
};

const renderTerminal = async ctx => {
  const themeData = await getTheme(ctx);
  const _theme = getThemeConfig(themeData);
  const { title, favicon, theme, defaultTheme, logo } = _theme;
  const useDefaultTheme = !startsWith(logo, '/theme');
  const importMap = getImportMap();

  try {
    const manifest = getManifest('terminal');
    const dllManifest = getDllManifest();
    const [user, ksConfig, runtime] = await Promise.all([
      getCurrentUser(ctx),
      getKSConfig(ctx),
      getK8sRuntime(ctx),
    ]);
    const localeManifest = getLocaleManifest();

    await ctx.render('terminal', {
      manifest,
      dllManifest,
      isDev: global.MODE_DEV,
      title: useDefaultTheme ? defaultTheme.tabTitle : title,
      favicon,
      hostname: ctx.hostname,
      importMap: JSON.stringify(importMap),
      globals: encodeURIComponent(
        JSON.stringify({
          config: clientConfig,
          manifest,
          localeManifest,
          user,
          ksConfig,
          runtime,
          theme,
          defaultTheme,
          useDefaultTheme,
        }),
      ),
    });
  } catch (err) {
    await renderViewErr(ctx, err);
  }
};

const renderMarkdown = async ctx => {
  await ctx.render('blank_markdown');
};

const renderView = async ctx => {
  let themePromise;
  try {
    const clusterRole = await getClusterRole(ctx);
    // Theme and user reads do not depend on the configuration response.
    // Share only this request's theme with the success/error render paths.
    themePromise = getTheme(ctx);

    const [ksConfig, user, runtime, installedExtensions, themeData] = await Promise.all([
      getKSConfig(ctx),
      getCurrentUser(ctx, clusterRole),
      getK8sRuntime(ctx),
      getInstalledExtensions(ctx),
      themePromise,
    ]);

    await renderIndex(
      ctx,
      {
        ksConfig: {
          ...ksConfig,
          metrics_server: false,
        },
        user,
        runtime,
        clusterRole,
        installedExtensions,
        config: {
          ...clientConfig,
          nativeProjectPodPages: process.env.NATIVE_PROJECT_POD_PAGES === 'true',
          nativeProjectWorkloadPages: process.env.NATIVE_PROJECT_WORKLOAD_PAGES === 'true',
          supportGpuType: [...clientConfig.supportGpuType],
        },
      },
      themeData,
    );
  } catch (err) {
    await renderViewErr(ctx, err, themePromise);
  }
};

const renderV3View = async ctx => {
  let themePromise;
  try {
    const clusterRole = await getClusterRole(ctx);
    // Theme and user reads do not depend on the configuration response.
    // Share only this request's theme with the success/error render paths.
    themePromise = getTheme(ctx);

    const [ksConfig, user, runtime, themeData] = await Promise.all([
      getKSConfig(ctx),
      getCurrentUser(ctx, clusterRole),
      getK8sRuntime(ctx),
      themePromise,
    ]);

    await renderV3Index(
      ctx,
      {
        ksConfig: {
          ...ksConfig,
          metrics_server: false,
        },
        user,
        runtime,
        clusterRole,
        config: {
          ...clientConfig,
          supportGpuType: [...clientConfig.supportGpuType],
        },
      },
      themeData,
    );
  } catch (err) {
    await renderViewErr(ctx, err, themePromise);
  }
};

const renderLogin = async ctx => {
  const referer = ctx.querystring.split('referer=')[1];

  if (isValidReferer(referer)) {
    if (referer === '/dist/') {
      ctx.cookies.set('referer', '/dashboard');
    } else {
      ctx.cookies.set('referer', referer);
    }
  }

  const [oauthServers, themeData] = await Promise.all([getOAuthInfo(ctx), getTheme(ctx)]);

  await renderAuthentication(ctx, { oauthServers: oauthServers || [] }, themeData);
};

const renderLoginConfirm = async ctx => {
  const usrName = ctx.cookies.get('defaultUser') || '';
  await renderAuthentication(ctx, {
    user: {
      username: safeBase64.safeAtob(usrName),
      email: ctx.cookies.get('defaultEmail'),
    },
  });
};

module.exports = {
  renderView,
  renderV3View,
  renderTerminal,
  renderLogin,
  renderMarkdown,
  renderLoginConfirm,
};
