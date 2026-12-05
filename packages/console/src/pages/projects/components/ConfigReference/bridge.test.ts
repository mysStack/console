import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CONFIG_REFERENCE_ENTRY_SELECTOR,
  resolveConfigReferenceEventTarget,
  CONFIG_REFERENCE_ENVIRONMENT_ACTION_SELECTOR,
  CONFIG_REFERENCE_INJECTION_RETRY_LIMIT,
  configReferenceContainerFromHeading,
  findConfigReferenceAction,
  findConfigReferenceEnvSections,
  findConfigReferenceContainerName,
  findConfigReferenceMountParent,
  findNativeEnvFromEditor,
  createNativeEnvFromVisibility,
  getConfigReferenceNativeEditRoots,
  getConfigReferenceWujieAppWindow,
  resolveConfigReferenceFormRoot,
  resolveConfigReferenceEnvRoot,
  injectConfigReferenceEntry,
  installConfigReferenceNativeEdit,
  shouldInjectConfigReferenceEntry,
  shouldWaitForConfigReferenceShadowRoot,
  shouldRetryConfigReferenceInjection,
} from './bridge';

test('waits for the action Wujie shadow root before binding the bridge', () => {
  const host = {} as HTMLElement;
  assert.equal(shouldWaitForConfigReferenceShadowRoot(host, 'consoleV3Actions'), true);
  assert.equal(shouldWaitForConfigReferenceShadowRoot(host, 'consolev3'), false);
  assert.equal(
    shouldWaitForConfigReferenceShadowRoot({ shadowRoot: {} } as HTMLElement, 'consoleV3Actions'),
    false,
  );
});

test('keeps retrying configuration reference injection for a still-loading V3 form', () => {
  assert.equal(shouldRetryConfigReferenceInjection(0), true);
  assert.equal(
    shouldRetryConfigReferenceInjection(CONFIG_REFERENCE_INJECTION_RETRY_LIMIT - 1),
    true,
  );
  assert.equal(shouldRetryConfigReferenceInjection(CONFIG_REFERENCE_INJECTION_RETRY_LIMIT), false);
});

test('Wujie 编辑设置拦截要覆盖宿主 document、iframe document 和 shadow', () => {
  const host = { id: 'host' } as unknown as Document;
  const iframeDoc = { id: 'iframe' } as unknown as Document;
  const shadow = { id: 'shadow' } as unknown as ShadowRoot;
  const appWindow = { document: iframeDoc } as Window;
  assert.deepEqual(getConfigReferenceNativeEditRoots(host, appWindow, shadow), [
    host,
    iframeDoc,
    shadow,
  ]);
  assert.deepEqual(getConfigReferenceNativeEditRoots(host, { document: host } as Window, null), [
    host,
  ]);
});

test('原生页面没有 consolev3 时不能把随便一个 iframe 当成配置引用桥', () => {
  const stray = { contentWindow: { document: { id: 'toolbox' } } };
  const host = {
    querySelector: () => null,
    querySelectorAll: (selector: string) => (selector === 'iframe' ? [stray] : []),
  } as unknown as Document;
  assert.equal(getConfigReferenceWujieAppWindow(host), undefined);
});

test('只从 consolev3 的 iframe 取配置引用桥窗口', () => {
  const appWindow = { document: { id: 'v3' } };
  const app = {
    querySelectorAll: (selector: string) =>
      selector === 'iframe' ? [{ contentWindow: appWindow }] : [],
    shadowRoot: null,
  };
  const host = {
    querySelector: (selector: string) =>
      selector === 'wujie-app[data-wujie-id="consolev3"]' ? app : null,
  } as unknown as Document;
  assert.equal(getConfigReferenceWujieAppWindow(host), appWindow);
});

test('Wujie iframe 里的下拉菜单也要进拦截根', () => {
  const iframeDoc = { id: 'iframe-doc' } as unknown as Document;
  const host = {
    querySelectorAll: (selector: string) =>
      selector === 'iframe' ? [{ contentDocument: iframeDoc }] : [],
  } as unknown as Document;
  const roots = getConfigReferenceNativeEditRoots(host);
  assert.equal(roots.includes(host), true);
  assert.equal(roots.includes(iframeDoc), true);
});

test('环境变量页展示要从有容器卡片的 iframe 根取，不能停在宿主空壳', () => {
  const host = {
    querySelector: () => null,
    querySelectorAll: () => [],
    defaultView: {
      location: {
        pathname: '/dev-workspace/clusters/host/projects/dev-wes/deployments/x/env',
      },
    },
  } as unknown as Document;
  const iframe = fakeEnvTabDocument([{ name: 'wes-v2-bench-appcds' }]);
  assert.equal(resolveConfigReferenceEnvRoot([host, iframe]), iframe);
  assert.equal(
    resolveConfigReferenceFormRoot([host, iframe]),
    host,
    'without an editor dialog the form picker must not steal the env-tab root',
  );
});

test('V3 原生环境变量卡片已展示配置引用时不再注入宿主汇总', () => {
  const legacy = fakeEnvTabDocument([{ name: 'example' }]);
  const native = {
    querySelector: (selector: string) =>
      selector === '[data-test="native-config-reference-env"]' ? {} : null,
  } as unknown as Document;
  assert.equal(resolveConfigReferenceEnvRoot([legacy, native]), undefined);
});

test('注入根优先选已经出现批量引用锚点的 document', () => {
  const empty = {
    querySelector: () => null,
    querySelectorAll: () => [],
  } as unknown as Document;
  const button = {
    tagName: 'BUTTON',
    closest: () => null,
    getAttribute: () => null,
    parentElement: null,
  };
  const withAction = {
    querySelector: (selector: string) =>
      selector === '[data-test="add-env-configmap"]' ? button : null,
    querySelectorAll: (selector: string) =>
      selector === '[data-test="add-env-configmap"]' ? [button] : [],
  } as unknown as Document;
  assert.equal(resolveConfigReferenceFormRoot([empty, withAction]), withAction);
});

test('native settings activation opens the controlled action before the old editor and leaves other actions untouched', () => {
  const root = new EventTarget();
  let opened = 0,
    oldOpened = 0;
  const uninstall = installConfigReferenceNativeEdit(root as unknown as Document, () => {
    opened += 1;
  });
  root.addEventListener('click', () => {
    oldOpened += 1;
  });
  const nativeClick = () => {
    const event = new Event('click', { cancelable: true });
    Object.defineProperty(event, 'target', {
      value: {
        closest: (selector: string) => (selector.includes('detail-editConfigTemplate') ? {} : null),
      },
    });
    root.dispatchEvent(event);
    return event;
  };
  assert.equal(nativeClick().defaultPrevented, true);
  assert.equal(opened, 1);
  assert.equal(oldOpened, 0, 'the old modal must not open as well');
  const other = new Event('click', { cancelable: true });
  Object.defineProperty(other, 'target', { value: { closest: () => null } });
  root.dispatchEvent(other);
  assert.equal(opened, 1);
  assert.equal(oldOpened, 1);
  uninstall();
  nativeClick();
  assert.equal(opened, 1);
  assert.equal(oldOpened, 2);
});

// NOTE: the two selector assertions below only pin the constants this module
// exports. They can NOT detect the real risk — that the *prebuilt V3 artifact*
// stopped shipping `data-test="add-env-configmap"`. That can only be caught
// against a running console; see warnAnchorMissing().
test('targets the environment variable actions instead of the workload detail tabs', () => {
  assert.equal(CONFIG_REFERENCE_ENVIRONMENT_ACTION_SELECTOR, '[data-test="add-env-configmap"]');
  assert.equal(CONFIG_REFERENCE_ENTRY_SELECTOR, '[data-test="config-reference-entry"]');
  assert.equal(shouldInjectConfigReferenceEntry({ actionExists: true, entryExists: false }), true);
  assert.equal(shouldInjectConfigReferenceEntry({ actionExists: true, entryExists: true }), false);
  assert.equal(
    shouldInjectConfigReferenceEntry({ actionExists: false, entryExists: false }),
    false,
  );
});

const fakeDocument = (dialogOpen: boolean) =>
  ({
    querySelectorAll: () => [],
    querySelector: (selector: string) => (selector === '[role="dialog"]' && dialogOpen ? {} : null),
    defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) },
  }) as unknown as Document;

const captureWarnings = (run: () => void) => {
  const warnings: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args);
  };
  try {
    run();
  } finally {
    console.warn = original;
  }
  return warnings;
};

test('warns once when a dialog is open but the V3 anchor is gone', () => {
  const document = fakeDocument(true);
  const warnings = captureWarnings(() => {
    // called repeatedly on purpose: the mount hook runs on every DOM mutation
    assert.equal(
      injectConfigReferenceEntry(document, '配置引用', () => undefined),
      false,
    );
    assert.equal(
      injectConfigReferenceEntry(document, '配置引用', () => undefined),
      false,
    );
    assert.equal(
      injectConfigReferenceEntry(document, '配置引用', () => undefined),
      false,
    );
  });
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /add-env-configmap/);
});

test('stays silent while no container dialog is open', () => {
  const document = fakeDocument(false);
  const warnings = captureWarnings(() => {
    assert.equal(
      injectConfigReferenceEntry(document, '配置引用', () => undefined),
      false,
    );
  });
  assert.equal(warnings.length, 0);
});

test('injects a matching button and forwards activation to the inline editor', () => {
  const buttons: Array<{
    dataset: Record<string, string>;
    textContent: string;
    before: unknown;
    click: (event?: { preventDefault: () => void; stopPropagation: () => void }) => void;
  }> = [];
  let activated = 0;
  // Declared with the event signature so `typeof injectedClick` still matches the
  // listener the bridge registers; the implementation takes no argument.
  let injectedClick: (event?: {
    preventDefault: () => void;
    stopPropagation: () => void;
  }) => void = () => undefined;
  const content = { className: 'button-content' } as HTMLElement;
  const createdContent = { className: '', textContent: '' };
  const action = {
    nextSibling: null,
    getAttribute: () => null,
    parentElement: {
      querySelector: (selector: string) =>
        selector === CONFIG_REFERENCE_ENTRY_SELECTOR ? null : undefined,
      insertBefore: (
        entry: {
          dataset: Record<string, string>;
          textContent: string;
          click: (event?: { preventDefault: () => void; stopPropagation: () => void }) => void;
        },
        before: unknown,
      ) =>
        buttons.push({
          dataset: entry.dataset,
          textContent: entry.textContent,
          before,
          click: injectedClick,
        }),
    },
    querySelector: () => content,
    closest: () => null,
    cloneNode: () => ({
      dataset: {} as Record<string, string>,
      textContent: '',
      type: '',
      querySelector: () => null,
      addEventListener: (_event: string, listener: typeof injectedClick) => {
        injectedClick = listener;
      },
      appendChild: function (child: { textContent: string }) {
        this.textContent = child.textContent;
      },
    }),
    addEventListener: () => undefined,
  } as unknown as HTMLButtonElement;
  const documentWithAction = {
    querySelector: (selector: string) =>
      selector === CONFIG_REFERENCE_ENVIRONMENT_ACTION_SELECTOR ? action : null,
    querySelectorAll: (selector: string) =>
      selector === CONFIG_REFERENCE_ENVIRONMENT_ACTION_SELECTOR ? [action] : [],
    defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) },
    createElement: () => createdContent,
  } as unknown as Document;

  assert.equal(
    injectConfigReferenceEntry(documentWithAction, '配置引用', () => {
      activated += 1;
    }),
    true,
  );
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].dataset.test, 'config-reference-entry');
  assert.equal(buttons[0].textContent, '配置引用');
  assert.equal(buttons[0].before, action.nextSibling);
  buttons[0].click({ preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(activated, 1);
});

test('prefers the visible action in the active dialog', () => {
  const hidden = {
    closest: () => null,
    getAttribute: () => null,
    parentElement: null,
  } as unknown as HTMLButtonElement;
  const visible = {
    closest: (selector: string) => (selector === '[role="dialog"]' ? {} : null),
    getAttribute: () => null,
    parentElement: null,
  } as unknown as HTMLButtonElement;
  const document = {
    querySelectorAll: () => [hidden, visible],
    defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) },
  } as unknown as Document;

  assert.equal(findConfigReferenceAction(document), visible);
});

test('mounts the inline editor beside the V3 action row', () => {
  const rowParent = { className: 'text-right' } as HTMLElement;
  const row = { parentElement: rowParent } as HTMLElement;
  const action = { parentElement: row } as HTMLButtonElement;

  assert.equal(findConfigReferenceMountParent(action), rowParent);
});

test('reads the visible V3 container editor as the configuration target', () => {
  const visibleInput = {
    value: 'wes-v2-server',
    getAttribute: () => null,
    parentElement: null,
  } as unknown as HTMLInputElement;
  const document = {
    querySelectorAll: (selector: string) =>
      selector.includes('input[placeholder="Container Name*"]') ? [visibleInput] : [],
    defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) },
  } as unknown as Document;

  assert.equal(findConfigReferenceContainerName(document), 'wes-v2-server');
});

test('identifies the Chinese editor container without guessing the main container', () => {
  const input = { value: 'nginx', getAttribute: () => null, parentElement: null };
  const document = {
    querySelectorAll: (selector: string) =>
      selector.includes('input[placeholder="容器名称*"]') ? [input] : [],
    defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) },
  } as unknown as Document;
  assert.equal(findConfigReferenceContainerName(document), 'nginx');
});

test('identifies the native container name field which has no placeholder', () => {
  const input = { value: 'nginx', getAttribute: () => null, parentElement: null };
  const document = {
    querySelectorAll: (selector: string) =>
      selector.includes('input[name="name"][id="name"][maxlength="63"]') ? [input] : [],
    defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) },
  } as unknown as Document;
  assert.equal(findConfigReferenceContainerName(document), 'nginx');
});

interface FakeCard {
  name: string;
  href?: string;
  nested?: boolean;
  fullHref?: boolean;
}

/**
 * Stand-in for the read-only environment tab: `div.detail-page-content` holding a
 * tab bar and a pane, the pane holding one card per container, each card holding a
 * heading whose first child is the container glyph.
 */
const fakeEnvTabDocument = (cards: FakeCard[], activeHref = '/env') => {
  const firstMarker = (node: any): any => {
    if (!node) return undefined;
    if (typeof node.getAttribute === 'function') return node;
    return (node.children || []).map(firstMarker).find(Boolean);
  };
  const pane: any = {
    children: [],
    querySelectorAll: (selector: string) =>
      selector === 'use' ? pane.children.map(firstMarker).filter(Boolean) : [],
  };

  pane.children = cards.map(card => {
    const marker: any = {
      parentElement: undefined,
      getAttribute: (attribute: string) =>
        attribute === 'href'
          ? card.href || (card.fullHref ? '/assets/icons.svg#icon-docker' : '#icon-docker')
          : null,
    };
    const heading: any = {
      textContent: `容器：${card.name}`,
      children: [marker],
      parentElement: undefined,
      contains: (node: any) => node === marker,
    };
    const wrapper: any = {
      children: [heading, { textContent: 'DB111', children: [] }],
      parentElement: pane,
      contains: (node: any) => node === heading || heading.contains(node),
    };
    marker.parentElement = heading;
    heading.parentElement = wrapper;
    if (!card.nested) return wrapper;
    const list: any = { children: [wrapper], parentElement: pane };
    wrapper.parentElement = list;
    return list;
  });

  const content: any = {
    children: [{}, pane],
    lastElementChild: pane,
    querySelector: (selector: string) =>
      selector === 'a[aria-current="page"]' ? { getAttribute: () => activeHref } : null,
  };

  return {
    querySelector: (selector: string) => (selector === 'div.detail-page-content' ? content : null),
    querySelectorAll: () => [],
    defaultView: { location: { pathname: activeHref } },
  } as unknown as Document;
};

test('reads the container name out of a card heading, in either script', () => {
  assert.equal(configReferenceContainerFromHeading('容器：ams-server'), 'ams-server');
  assert.equal(configReferenceContainerFromHeading('Container: log-sidecar'), 'log-sidecar');
  assert.equal(configReferenceContainerFromHeading('容器：  spaced  '), 'spaced');
  // a container name can never contain a colon, so the last separator wins
  assert.equal(configReferenceContainerFromHeading('a: b: main'), 'main');
  assert.equal(configReferenceContainerFromHeading('no-separator'), 'no-separator');
  assert.equal(configReferenceContainerFromHeading(''), '');
});

test('finds one section per container card, in page order', () => {
  const sections = findConfigReferenceEnvSections(
    fakeEnvTabDocument([{ name: 'main' }, { name: 'sidecar' }]),
  );
  assert.deepEqual(
    sections.map(section => [section.containerName, section.index]),
    [
      ['main', 0],
      ['sidecar', 1],
    ],
  );
});

test('ignores headings that are not container cards', () => {
  const sections = findConfigReferenceEnvSections(
    fakeEnvTabDocument([{ name: 'main' }, { name: 'other', href: '#icon-something-else' }]),
  );
  assert.deepEqual(
    sections.map(section => section.containerName),
    ['main'],
  );
});

test('finds cards nested below the active environment pane and accepts sprite URLs', () => {
  const sections = findConfigReferenceEnvSections(
    fakeEnvTabDocument([{ name: 'main', nested: true, fullHref: true }]),
  );
  assert.deepEqual(
    sections.map(section => section.containerName),
    ['main'],
  );
});

test('shares the native body with manual env and container collapse', () => {
  const sections = findConfigReferenceEnvSections(fakeEnvTabDocument([{ name: 'main' }]));
  assert.equal(sections[0].body, sections[0].card.children[1]);
});

test('does not mistake a shared multi-container list wrapper for a container card', () => {
  const document = fakeEnvTabDocument([{ name: 'main' }, { name: 'nginx' }]);
  const pane: any = document.querySelector('div.detail-page-content')?.lastElementChild;
  const cards = pane.children;
  const list: any = { children: cards, parentElement: pane };
  cards.forEach((card: any) => {
    card.parentElement = list;
  });
  pane.children = [list];
  pane.querySelectorAll = () => cards.map((card: any) => card.children[0].children[0]);
  const sections = findConfigReferenceEnvSections(document);
  assert.deepEqual(
    sections.map(section => section.containerName),
    ['main', 'nginx'],
  );
  assert.equal(sections[0].card, cards[0]);
  assert.equal(sections[1].card, cards[1]);
});

test('uses the complete container card when the docker heading has nested leading controls', () => {
  const contains = (root: any, target: any): boolean =>
    root === target || (root.children || []).some((child: any) => contains(child, target));
  const node = (textContent = '', children: any[] = []) => {
    const element: any = {
      textContent,
      children,
      parentElement: undefined,
      contains(target: any) {
        return contains(this, target);
      },
    };
    children.forEach(child => {
      child.parentElement = element;
    });
    return element;
  };

  const marker: any = {
    getAttribute: (attribute: string) => (attribute === 'href' ? '#icon-docker' : null),
    parentElement: undefined,
  };
  const glyph = node('', [marker]);
  const headingContent = node('Container: ams-server', [glyph]);
  // The live V3 heading has an empty leading control before the translated title.
  // Treating this heading wrapper as the card makes children[0] empty and loses
  // the container name, which is the regression this fixture protects against.
  const headingWrapper = node('Container: ams-server', [node(''), headingContent]);
  const card = node('Container: ams-serverNo Environment Variable Found', [
    headingWrapper,
    node('No Environment Variable Found'),
  ]);
  const pane: any = node(card.textContent, [card]);
  pane.querySelectorAll = (selector: string) => (selector === 'use' ? [marker] : []);
  const content: any = node(pane.textContent, [node('tabs'), pane]);
  content.lastElementChild = pane;
  content.querySelector = (selector: string) =>
    selector === 'a[aria-current="page"]' ? { getAttribute: () => '/env' } : null;
  const document = {
    querySelector: (selector: string) => (selector === 'div.detail-page-content' ? content : null),
    defaultView: { location: { pathname: '/env' } },
  } as unknown as Document;

  const sections = findConfigReferenceEnvSections(document);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].containerName, 'ams-server');
  assert.equal(sections[0].card, card);
});

test('finds no section while another tab is active', () => {
  assert.deepEqual(
    findConfigReferenceEnvSections(fakeEnvTabDocument([{ name: 'main' }], '/resource-status')),
    [],
  );
});

test('confirmation tracking uses the original button across an open shadow boundary', () => {
  const host = { closest: () => null };
  const button = { closest: () => button };
  const event = { target: host, composedPath: () => [button, host] } as unknown as Event;
  assert.equal(resolveConfigReferenceEventTarget(event), button);
  assert.equal(resolveConfigReferenceEventTarget({ target: host } as unknown as Event), host);
});

// The physical iframe can outlive an Actions instance briefly as it closes.
test('binds the current Wujie app without borrowing the other action iframe', () => {
  const mainDoc = { id: 'main' } as unknown as Document;
  const actionDoc = { id: 'actions' } as unknown as Document;
  const main = { document: mainDoc, __WUJIE: { id: 'consolev3' } } as unknown as Window;
  const host = {
    querySelectorAll: () => [
      { contentDocument: mainDoc, contentWindow: main, name: 'consolev3' },
      { contentDocument: actionDoc, contentWindow: {}, name: 'consoleV3Actions' },
    ],
  } as unknown as Document;
  const roots = getConfigReferenceNativeEditRoots(host, main);
  assert.deepEqual(roots, [host, mainDoc]);
});

test('a detached Wujie root cannot prevent rebinding or cleaning up live roots', () => {
  const broken = {
    addEventListener: () => {
      throw new TypeError('detached document');
    },
  } as unknown as Document;
  assert.doesNotThrow(() => installConfigReferenceNativeEdit(broken, () => {})());
  const detachedAfterBinding = {
    addEventListener: () => {},
    removeEventListener: () => {
      throw new TypeError('detached document');
    },
  } as unknown as Document;
  const uninstall = installConfigReferenceNativeEdit(detachedAfterBinding, () => {});
  assert.doesNotThrow(uninstall);
});

function fakeEnvFromForm(matches = true, originalDisplay = '') {
  let display = originalDisplay;
  let priority = originalDisplay ? 'important' : '';
  const item = {
    classList: { contains: (name: string) => name === 'form-item' },
    querySelector: (selector: string) =>
      matches && selector === '[data-test="env-from-prefix"]' ? {} : null,
    style: {
      getPropertyValue: () => display,
      getPropertyPriority: () => priority,
      setProperty: (_name: string, value: string, nextPriority: string) => {
        display = value;
        priority = nextPriority;
      },
      removeProperty: () => {
        display = '';
        priority = '';
      },
    },
  } as unknown as HTMLElement;
  const action = {
    closest: (selector: string) =>
      selector === '.form-item'
        ? {
            parentElement: {
              classList: { contains: (name: string) => name === 'form-group-content' },
            },
            nextElementSibling: item,
          }
        : null,
  } as unknown as HTMLButtonElement;
  return { action, item, display: () => display, priority: () => priority };
}

test('single reference editor targets only the adjacent native envFrom Form.Item', () => {
  const expected = fakeEnvFromForm();
  assert.equal(findNativeEnvFromEditor(expected.action), expected.item);
  assert.equal(findNativeEnvFromEditor(fakeEnvFromForm(false).action), undefined);
  assert.equal(findNativeEnvFromEditor(undefined), undefined);
});

test('managed edit hides bound native references, restores on switch, fallback and cleanup', () => {
  const first = fakeEnvFromForm(true, 'block');
  const second = fakeEnvFromForm();
  const sync = createNativeEnvFromVisibility();
  sync(first.action, false);
  assert.equal(first.display(), 'block');
  sync(first.action, true);
  sync(first.action, true);
  assert.equal(first.display(), 'none');
  assert.equal(first.priority(), 'important');
  sync(second.action, true);
  assert.equal(first.display(), 'block');
  assert.equal(first.priority(), 'important');
  assert.equal(second.display(), 'none');
  sync(second.action, false);
  assert.equal(second.display(), '');
  sync(second.action, true);
  sync();
  assert.equal(second.display(), '');
});
