/** Read the native control before DOM event retargeting crosses a ShadowRoot. */
export function resolveConfigReferenceEventTarget(event: Event): Element | null {
  const original = event
    .composedPath?.()
    .find(node => typeof (node as Element)?.closest === 'function');
  return (original || event.target) as Element | null;
}

export const CONFIG_REFERENCE_ENTRY_SELECTOR = '[data-test="config-reference-entry"]';
export const CONFIG_REFERENCE_ENVIRONMENT_ACTION_SELECTOR = '[data-test="add-env-configmap"]';

export interface ConfigReferenceInjectionState {
  actionExists: boolean;
  entryExists: boolean;
}

export const CONFIG_REFERENCE_INJECTION_RETRY_LIMIT = 50;

/** Keep the editor action visible while the embedded V3 form finishes loading. */
export function shouldRetryConfigReferenceInjection(attempt: number): boolean {
  return attempt < CONFIG_REFERENCE_INJECTION_RETRY_LIMIT;
}

/**
 * Wujie can notify afterMount before the action app has attached its shadow
 * root. Binding to the iframe document at that point misses the form that is
 * mounted into the shadow root a moment later.
 */
export function shouldWaitForConfigReferenceShadowRoot(
  host: HTMLElement | null | undefined,
  appName: 'consolev3' | 'consoleV3Actions',
): boolean {
  return appName === 'consoleV3Actions' && Boolean(host) && !host?.shadowRoot;
}

export type ConfigReferenceDomRoot = Document | ShadowRoot;

/**
 * V3「更多操作」dropdown is portaled. It may live in the Wujie shadow,
 * the iframe document, or the host document — intercept all three.
 */
export function getConfigReferenceNativeEditRoots(
  hostDocument: Document,
  appWindow?: Window,
  shadow?: ShadowRoot | null,
): ConfigReferenceDomRoot[] {
  const roots: ConfigReferenceDomRoot[] = [];
  const getAppId = (app?: Window | null) =>
    (app as (Window & { __WUJIE?: { id?: string } }) | undefined)?.__WUJIE?.id;
  const appId = getAppId(appWindow);
  const add = (root: ConfigReferenceDomRoot | null | undefined) => {
    if (root && !roots.includes(root)) {
      roots.push(root);
    }
  };
  const addIframes = (node: ParentNode | Document | ShadowRoot | null | undefined) => {
    if (!node || typeof (node as ParentNode).querySelectorAll !== 'function') {
      return;
    }
    (node as ParentNode).querySelectorAll('iframe').forEach(frame => {
      try {
        const iframe = frame as HTMLIFrameElement;
        const frameId =
          getAppId(iframe.contentWindow) ||
          iframe.getAttribute?.('data-wujie-id') ||
          (iframe.name === 'consoleV3Actions' ? iframe.name : undefined);
        // A closed Actions sandbox can still be present while the main
        // application resumes. It does not belong to the main form root.
        if (!appId || !frameId || appId === frameId) add(iframe.contentDocument);
      } catch {
        // Cross-origin frames are not interceptable.
      }
    });
  };
  add(hostDocument);
  add(appWindow?.document);
  add(shadow ?? undefined);
  addIframes(hostDocument);
  addIframes(shadow ?? undefined);
  return roots;
}

/**
 * Workspace Wujie lives in `wujie-app[data-wujie-id="consolev3"]`. Native
 * cluster pages also have unrelated iframes (toolbox, etc.); binding those
 * as the V3 app observes the whole host document and the detail tab never
 * leaves its loading spinner.
 */
export function getConfigReferenceWujieAppWindow(hostDocument: Document): Window | undefined {
  const native = hostDocument.querySelector<HTMLIFrameElement>('iframe[data-native-v3]');
  if (native?.contentWindow) return native.contentWindow;
  const app = hostDocument.querySelector('wujie-app[data-wujie-id="consolev3"]');
  if (!app) return undefined;
  const frames = [
    ...Array.from(app.querySelectorAll('iframe')),
    ...Array.from(app.shadowRoot?.querySelectorAll('iframe') ?? []),
  ];
  for (const frame of frames) {
    try {
      if (frame.contentWindow?.document) {
        return frame.contentWindow;
      }
    } catch {
      // Cross-origin frames are ignored.
    }
  }
  return undefined;
}

export function resolveConfigReferenceFormRoot(
  roots: ConfigReferenceDomRoot[],
): ConfigReferenceDomRoot | undefined {
  return (
    roots.find(root => Boolean(findConfigReferenceAction(root))) ||
    roots.find(root => Boolean(root.querySelector?.('[role="dialog"]'))) ||
    roots[0]
  );
}

/** Read-only 环境变量 tab cards live in the Wujie iframe, not the host shell. */
export function resolveConfigReferenceEnvRoot(
  roots: ConfigReferenceDomRoot[],
): ConfigReferenceDomRoot | undefined {
  // New Embed versions render envFrom inside their own container card. Keep
  // the DOM bridge as a compatibility fallback for older embedded pages.
  if (roots.some(root => root.querySelector('[data-test="native-config-reference-env"]'))) {
    return undefined;
  }
  return roots.find(root => findConfigReferenceEnvSections(root).length > 0);
}

export function installConfigReferenceNativeEdit(root: ConfigReferenceDomRoot, onOpen: () => void) {
  const handleClick = (event: Event) => {
    const target = event.target as Element | null;
    if (
      !target?.closest?.(
        '[data-test="detail-editConfigTemplate"], li.menu-item:has([data-test="detail-editConfigTemplate"])',
      )
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    onOpen();
  };
  // Capture before the native delegated React handler creates its own modal.
  try {
    root.addEventListener('click', handleClick, { capture: true });
  } catch {
    // Wujie document proxies may already be detached. Other live roots
    // still receive their own listeners independently.
    return () => {};
  }
  return () => {
    try {
      root.removeEventListener('click', handleClick, { capture: true });
    } catch {
      // The owning Wujie document was destroyed after binding.
    }
  };
}

function getRootDocument(root: ConfigReferenceDomRoot): Document {
  return (root as ShadowRoot).ownerDocument || (root as Document);
}

export function shouldInjectConfigReferenceEntry({
  actionExists,
  entryExists,
}: ConfigReferenceInjectionState): boolean {
  return actionExists && !entryExists;
}

function isVisibleAction(root: ConfigReferenceDomRoot, element: HTMLElement): boolean {
  let current: HTMLElement | null = element;
  while (current) {
    if (current.getAttribute?.('aria-hidden') === 'true') {
      return false;
    }
    const style = getRootDocument(root).defaultView?.getComputedStyle(current);
    if (style && (style.display === 'none' || style.visibility === 'hidden')) {
      return false;
    }
    current = current.parentElement as HTMLElement | null;
  }
  return true;
}

/** Reads the container currently being edited by the embedded V3 form. */
export function findConfigReferenceContainerName(root: ConfigReferenceDomRoot): string | undefined {
  const inputs = Array.from(
    root.querySelectorAll<HTMLInputElement>(
      'input[placeholder="Container Name*"], input[placeholder="容器名称*"], ' +
        'input[data-test="container-name"], input[name="name"][id="name"][maxlength="63"]',
    ),
  ).filter(input => isVisibleAction(root, input));
  const value = inputs[inputs.length - 1]?.value?.trim();
  return value || undefined;
}

export function findConfigReferenceAction(
  root: ConfigReferenceDomRoot,
): HTMLButtonElement | undefined {
  const actions = Array.from(
    root.querySelectorAll<HTMLButtonElement>(CONFIG_REFERENCE_ENVIRONMENT_ACTION_SELECTOR),
  ).filter(action => isVisibleAction(root, action));

  const dialogActions = actions.filter(action => action.closest('[role="dialog"]'));
  return dialogActions[dialogActions.length - 1] || actions[actions.length - 1];
}

/**
 * Returns the V3 action-row container where the injected entry should mount its
 * inline editor. Keeping this beside the native V3 action row is important:
 * the editor is part of the existing container dialog, not a second route or
 * drawer owned by the host console.
 */
export function findConfigReferenceMountParent(
  action: HTMLButtonElement | undefined,
): HTMLElement | undefined {
  const actionRow = action?.parentElement;
  return actionRow?.parentElement || actionRow || undefined;
}

/**
 * The embedded container Environments group has adjacent Form.Items for
 * explicit env and envFrom. Only the latter can be replaced by the managed
 * reference editor. Use the existing V3 prefix control as a semantic anchor
 * rather than CSS-module hashes or translated headings.
 */
export function findNativeEnvFromEditor(
  action: HTMLButtonElement | undefined,
): HTMLElement | undefined {
  const envItem = action?.closest<HTMLElement>('.form-item');
  const group = envItem?.parentElement;
  const referenceItem = envItem?.nextElementSibling as HTMLElement | null | undefined;
  if (
    !group?.classList.contains('form-group-content') ||
    !referenceItem?.classList.contains('form-item') ||
    !referenceItem.querySelector('[data-test="env-from-prefix"]') ||
    referenceItem.querySelector(CONFIG_REFERENCE_ENVIRONMENT_ACTION_SELECTOR)
  ) {
    return undefined;
  }
  return referenceItem;
}

/** Keep the native Form.Item mounted so the embedded form retains its value. */
export function createNativeEnvFromVisibility() {
  let current: HTMLElement | undefined;
  let restore: (() => void) | undefined;
  return (action?: HTMLButtonElement, managed = false) => {
    const next = managed ? findNativeEnvFromEditor(action) : undefined;
    if (next === current) return;
    restore?.();
    current = next;
    restore = undefined;
    if (!next) return;
    const display = next.style.getPropertyValue('display');
    const priority = next.style.getPropertyPriority('display');
    next.style.setProperty('display', 'none', 'important');
    restore = () => {
      if (display) next.style.setProperty('display', display, priority);
      else next.style.removeProperty('display');
    };
  };
}

/**
 * Documents we have already warned about. The mount hook runs on every DOM
 * mutation, so an un-guarded warning would flood the console while no container
 * dialog is open.
 */
const anchorWarnedRoots = new WeakSet<ConfigReferenceDomRoot>();

/**
 * Surfaces the silent-failure mode of this bridge: the embedded V3 console is a
 * prebuilt artifact, so if it ever renames its `data-test` attributes the
 * injection anchor stops matching and the entry simply never appears.
 *
 * We only warn while a container dialog is actually open, and only once per
 * document until the anchor is found again.
 */
function warnAnchorMissing(root: ConfigReferenceDomRoot): void {
  if (anchorWarnedRoots.has(root)) {
    return;
  }
  if (!root.querySelector('[role="dialog"]')) {
    return;
  }
  anchorWarnedRoots.add(root);
  // eslint-disable-next-line no-console
  console.warn(
    `[config-reference] no element matched ${CONFIG_REFERENCE_ENVIRONMENT_ACTION_SELECTOR} ` +
      'inside an open dialog, so the Configuration Reference entry was not injected. ' +
      'The embedded V3 console has probably changed its data-test attributes.',
  );
}

export const CONFIG_REFERENCE_ENV_NAME_SELECTOR = 'input[name="name"]';

/** How far to walk up from the V3 action row looking for the environment list. */
const ENV_LIST_MAX_HOPS = 4;

/**
 * Locates the embedded V3 environment-variable list.
 *
 * Verified against the live console (KubeSphere 4.1.1). The injected entry lives
 * inside the V3 action row, and the list of rows is an ANCESTOR of that row —
 * measured chain from the action button:
 *
 *   0 button | 1 action wrapper | 2 div.text-right  (0 name inputs)
 *   3 wrapper (0) | 4 the list root (33 name inputs, one per environment row)
 *
 * `input[name="name"]` is NOT unique in the container form — the container-name
 * and port-name inputs share it — so the scope has to be the list root and never
 * a broader ancestor. Walking up and taking the nearest match keeps that safe
 * even if V3 adds or removes wrapper elements.
 */
export function findManualEnvScope(action: HTMLButtonElement | undefined): HTMLElement | undefined {
  let node = findConfigReferenceMountParent(action);
  for (let hop = 0; node && hop < ENV_LIST_MAX_HOPS; hop += 1) {
    if (node.querySelector(CONFIG_REFERENCE_ENV_NAME_SELECTOR)) {
      return node;
    }
    node = node.parentElement as HTMLElement | undefined;
  }
  return undefined;
}

/**
 * Reads the environment-variable names currently present in the list, INCLUDING
 * unsaved edits — migrating from key-by-key references to a whole-file reference
 * is exactly when these start colliding with envFrom.
 *
 * Returns undefined when the list could not be located, so callers can tell
 * "no conflicts" apart from "could not read" and stay silent instead of warning
 * about something they never actually saw.
 */
export function readManualEnvNames(scope: HTMLElement | undefined): string[] | undefined {
  if (!scope) {
    return undefined;
  }

  return Array.from(scope.querySelectorAll<HTMLInputElement>(CONFIG_REFERENCE_ENV_NAME_SELECTOR))
    .map(input => (typeof input.value === 'string' ? input.value.trim() : ''))
    .filter(Boolean);
}

export function injectConfigReferenceEntry(
  root: ConfigReferenceDomRoot,
  label: string,
  onActivate: () => void,
): boolean {
  const action = findConfigReferenceAction(root);
  const parent = action?.parentElement;
  const entryExists = Boolean(parent?.querySelector(CONFIG_REFERENCE_ENTRY_SELECTOR));

  if (!action || !parent) {
    warnAnchorMissing(root);
    return false;
  }

  if (!shouldInjectConfigReferenceEntry({ actionExists: true, entryExists })) {
    return false;
  }

  // The anchor is back; allow a future regression to warn again.
  anchorWarnedRoots.delete(root);

  const entry = action.cloneNode(true) as HTMLButtonElement;
  entry.type = 'button';
  entry.dataset.test = 'config-reference-entry';
  const actionContent = action.querySelector<HTMLElement>('.button-content');
  if (actionContent) {
    const content = entry.querySelector<HTMLElement>('.button-content');
    if (content) {
      content.textContent = label;
    } else {
      const fallback = getRootDocument(root).createElement('div');
      fallback.className = actionContent.className;
      fallback.textContent = label;
      entry.appendChild(fallback);
    }
  } else {
    entry.textContent = label;
  }
  entry.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    onActivate();
  });

  parent.insertBefore(entry, action.nextSibling);
  return true;
}

/**
 * Mount point for the read-only 环境变量 tab.
 *
 * Detail pages render every tab inside `div.detail-page-content`, whose first
 * child is the tab bar and whose last child is the active pane. That class name
 * is semantic (unlike the hashed ones around it). Which tab is active cannot be
 * read from the label — it is translated — so two locale-independent signals are
 * accepted: the active tab's href, and the route itself.
 */
export const findConfigReferenceEnvTabPane = (root: ConfigReferenceDomRoot): HTMLElement | null => {
  if (!root) return null;
  const content = root.querySelector('div.detail-page-content') as HTMLElement | null;
  if (!content || content.children.length < 2) return null;

  const activeHref =
    (content.querySelector('a[aria-current="page"]') as HTMLAnchorElement | null)?.getAttribute(
      'href',
    ) || '';
  const pathname = getRootDocument(root).defaultView?.location?.pathname || '';
  if (!/\/env\/?$/.test(activeHref) && !/\/env\/?$/.test(pathname)) return null;

  return content.lastElementChild as HTMLElement;
};

/**
 * A container card heading reads "容器：<name>" (or "Container: <name>"). The
 * label is translated but a container name can never contain a colon, so the name
 * is whatever follows the last one.
 */
export const configReferenceContainerFromHeading = (label: string): string => {
  const trimmed = label.trim();
  // ASCII and fullwidth colons, written as escapes so this file stays immune to
  // whatever encoding the surrounding toolchain happens to use.
  const cut = [':', '\uFF1A'].reduce(
    (best, separator) => Math.max(best, trimmed.lastIndexOf(separator)),
    -1,
  );
  return cut >= 0 ? trimmed.slice(cut + 1).trim() : trimmed;
};

export interface ConfigReferenceEnvSection {
  containerName: string;
  /** Zero-based position of the card on the page, used as a matching fallback. */
  index: number;
  /** Native card and collapsible body; envFrom belongs inside the same body as env. */
  card: HTMLElement;
  body: HTMLElement;
}

function isDockerGlyph(use: SVGUseElement): boolean {
  const href = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
  // The embedded V3 bundle has used both a fragment and an asset URL ending in
  // that fragment.  Only the fragment itself is stable across the two builds.
  return href === '#icon-docker' || href.endsWith('#icon-docker');
}

function findContainerCard(marker: SVGUseElement, pane: HTMLElement): HTMLElement | null {
  let current = marker.parentElement as HTMLElement | null;
  while (current && current !== pane) {
    const heading = current.children[0];
    if (current.children.length >= 2 && (heading === marker || heading?.contains(marker))) {
      return current;
    }
    current = current.parentElement as HTMLElement | null;
  }
  return null;
}

function findContainerHeadingLabel(marker: SVGUseElement, card: HTMLElement): string {
  let current = marker.parentElement as HTMLElement | null;
  while (current && current !== card) {
    const label = current.textContent || '';
    if (/[:\uFF1A]/.test(label)) {
      return label;
    }
    current = current.parentElement as HTMLElement | null;
  }
  return card.children[0]?.textContent || '';
}

/**
 * One section per container on the read-only 环境变量 tab.
 *
 * That page renders a collapsible card per container, so a reference block belongs
 * inside the card of the container it describes. A single page-level block would
 * silently describe only the first container of a multi-container pod.
 *
 * The docker glyph on each heading (`#icon-docker`) is the stable hook: every
 * class name between the glyph and the card is hashed.
 */
export const findConfigReferenceEnvSections = (
  root: ConfigReferenceDomRoot,
): ConfigReferenceEnvSection[] => {
  const pane = findConfigReferenceEnvTabPane(root);
  if (!pane) return [];

  const sections: ConfigReferenceEnvSection[] = [];
  const cards = new Set<HTMLElement>();
  Array.from(pane.querySelectorAll('use'))
    .filter(isDockerGlyph)
    .forEach(marker => {
      const card = findContainerCard(marker, pane);
      if (!card) return;
      if (cards.has(card)) return;
      cards.add(card);
      const containerName = configReferenceContainerFromHeading(
        findContainerHeadingLabel(marker, card),
      );
      if (!containerName) return;
      const body = Array.from(card.children).find(
        (child, index) =>
          index > 0 && !(child as HTMLElement).dataset?.test?.startsWith('config-reference-'),
      ) as HTMLElement | undefined;
      if (!body) return;
      sections.push({ containerName, index: sections.length, card, body });
    });
  return sections;
};
