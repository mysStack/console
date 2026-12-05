import React, { lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { request, useV3action, workloadStore } from '@ks-console/shared';
import { notify } from '@kubed/components';
import WujieReact from 'wujie-react';
import { createConfigReferenceDraftSession } from './draft';
import { createConfigReferenceNativeCallbacks } from './nativeEdit';
import type { ConfigReferenceWorkloadModule } from './path';
export { getConfigReferencePath } from './path';
export type { ConfigReferencePathParams, ConfigReferenceWorkloadModule } from './path';
import {
  CONFIG_REFERENCE_ENTRY_SELECTOR,
  createNativeEnvFromVisibility,
  resolveConfigReferenceEventTarget,
  ConfigReferenceDomRoot,
  findConfigReferenceAction,
  findConfigReferenceEnvSections,
  findConfigReferenceContainerName,
  findConfigReferenceMountParent,
  findManualEnvScope,
  getConfigReferenceNativeEditRoots,
  getConfigReferenceWujieAppWindow,
  injectConfigReferenceEntry,
  installConfigReferenceNativeEdit,
  resolveConfigReferenceEnvRoot,
  resolveConfigReferenceFormRoot,
  readManualEnvNames,
  shouldWaitForConfigReferenceShadowRoot,
  shouldRetryConfigReferenceInjection,
} from './bridge';

const ConfigReferenceInline = lazy(() => import('./ConfigReferenceInline'));
const ConfigReferenceSummary = lazy(() => import('./ConfigReferenceSummary'));

export function useConfigReferenceBridge(module: ConfigReferenceWorkloadModule) {
  const { cluster, namespace, name } = useParams();
  const actions = useV3action();
  const sessionRef = useRef<ReturnType<typeof createConfigReferenceDraftSession>>();
  const mainWindowRef = useRef<Window>();
  const openEditorRef = useRef<(preferMain?: boolean) => void>();
  const closeMainEditorRef = useRef<() => void>();
  const openGenerationRef = useRef(0);
  const openingRef = useRef(false);
  const removeEditListenerRef = useRef<() => void>();
  const removeConfirmationListenerRef = useRef<() => void>();
  const [draftVersion, setDraftVersion] = useState(0);
  const observerRef = useRef<MutationObserver | undefined>();
  const entryRetryTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const rootRetryTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const domRootRef = useRef<ConfigReferenceDomRoot | undefined>();
  const inlineHostRef = useRef<HTMLElement | null>(null);
  const summaryHostRef = useRef<HTMLElement | null>(null);
  const [inlineHost, setInlineHost] = useState<HTMLElement | null>(null);
  const [summaryHost, setSummaryHost] = useState<HTMLElement | null>(null);
  const refreshKey = 0;
  // One host per container card on the read-only environment tab, keyed by
  // container name so a re-render of the page does not move our block.
  const envHostsRef = useRef<Map<string, HTMLElement>>(new Map());
  const envHeadingHostsRef = useRef<Map<string, HTMLElement>>(new Map());
  const [envHosts, setEnvHosts] = useState<
    Array<{ containerName: string; index: number; host: HTMLElement; headingHost: HTMLElement }>
  >([]);
  const [activeContainerName, setActiveContainerName] = useState<string | undefined>();
  const [manualEnvNames, setManualEnvNames] = useState<string[]>([]);
  const envScopeRef = useRef<HTMLElement | undefined>();
  const inputHandlerRef = useRef<(() => void) | undefined>();
  const nativeEnvFromVisibilityRef = useRef(createNativeEnvFromVisibility());

  const closeInline = useCallback(() => {
    const host = inlineHostRef.current;
    inlineHostRef.current = null;
    setInlineHost(null);
    host?.parentNode?.removeChild(host);
  }, []);

  const cleanup = useCallback(() => {
    if (entryRetryTimerRef.current) {
      clearTimeout(entryRetryTimerRef.current);
      entryRetryTimerRef.current = undefined;
    }
    if (rootRetryTimerRef.current) {
      clearTimeout(rootRetryTimerRef.current);
      rootRetryTimerRef.current = undefined;
    }
    observerRef.current?.disconnect();
    observerRef.current = undefined;
    removeEditListenerRef.current?.();
    removeEditListenerRef.current = undefined;
    removeConfirmationListenerRef.current?.();
    removeConfirmationListenerRef.current = undefined;
    if (domRootRef.current && inputHandlerRef.current) {
      domRootRef.current.removeEventListener('input', inputHandlerRef.current, true);
    }
    domRootRef.current = undefined;
    inputHandlerRef.current = undefined;
    closeInline();
    nativeEnvFromVisibilityRef.current();
    summaryHostRef.current?.parentNode?.removeChild(summaryHostRef.current);
    summaryHostRef.current = null;
    setSummaryHost(null);
    envHostsRef.current.forEach(host => host.parentNode?.removeChild(host));
    envHostsRef.current.clear();
    envHeadingHostsRef.current.forEach(host => host.remove());
    envHeadingHostsRef.current.clear();
    setEnvHosts([]);
  }, [closeInline]);

  const bindRoot = useCallback(
    (
      appWindow: Window,
      appName: 'consolev3' | 'consoleV3Actions',
      editing = appName === 'consoleV3Actions',
    ) => {
      cleanup();
      if (!appWindow?.document) {
        return;
      }
      const physicalAppName =
        (appWindow as Window & { __WUJIE?: { id?: string } }).__WUJIE?.id || appName;
      const app = document.querySelector<HTMLElement>(
        `wujie-app[data-wujie-id="${physicalAppName}"]`,
      );
      if (shouldWaitForConfigReferenceShadowRoot(app, appName)) {
        rootRetryTimerRef.current = setTimeout(() => {
          rootRetryTimerRef.current = undefined;
          bindRoot(appWindow, appName, editing);
        }, 50);
        return;
      }
      const collectRoots = () =>
        getConfigReferenceNativeEditRoots(document, appWindow, app?.shadowRoot);
      let root = resolveConfigReferenceFormRoot(collectRoots()) || appWindow.document;
      let rootDocument = (root as ShadowRoot).ownerDocument || (root as Document);
      const envLayoutCss = `
          [data-config-reference-empty="true"]:has([data-test="config-reference-env-heading-host"]) {
            position: static !important; transform: none !important;
            height: auto !important; min-height: 0 !important; width: auto !important;
            font-size: 0 !important; padding-top: 20px;
          }
          [data-test="config-reference-env-host"] { width: 100%; font-size: 12px; }
          [data-test="config-reference-env-heading-host"] { width: 100%; font-size: 12px; }
          div:has(> [data-test="config-reference-env-host"]) { flex-direction: column; }
        `;
      const ensureEnvLayout = (target: ConfigReferenceDomRoot) => {
        if (target.querySelector('[data-test="config-reference-env-layout"]')) return;
        const doc = (target as ShadowRoot).ownerDocument || (target as Document);
        const style = doc.createElement('style');
        style.dataset.test = 'config-reference-env-layout';
        style.textContent = envLayoutCss;
        (target instanceof ShadowRoot ? target : doc.head).appendChild(style);
      };
      ensureEnvLayout(root);

      let editingContainer: string | undefined;
      let containerIntent: 'confirm' | 'cancel' | undefined;
      const trackContainer = () => {
        const session = sessionRef.current;
        if (!editing || !session) return;
        const current = findConfigReferenceContainerName(root);
        if (current === editingContainer) return;
        if (editingContainer) {
          if (!current && containerIntent === 'confirm') session.confirmContainer();
          else session.cancelContainer();
          closeInline();
        }
        if (current) session.beginContainer(current);
        editingContainer = current;
        containerIntent = undefined;
        setActiveContainerName(current);
        setDraftVersion(value => value + 1);
      };
      const syncNativeEnvFromVisibility = (action: HTMLButtonElement | undefined) => {
        nativeEnvFromVisibilityRef.current(
          action,
          Boolean(
            editing &&
              sessionRef.current &&
              editingContainer &&
              action?.parentElement?.querySelector(CONFIG_REFERENCE_ENTRY_SELECTOR),
          ),
        );
      };
      const applyEntry = () => {
        root = resolveConfigReferenceFormRoot(collectRoots()) || appWindow.document;
        rootDocument = (root as ShadowRoot).ownerDocument || (root as Document);
        trackContainer();
        const action = findConfigReferenceAction(root);
        const parent = findConfigReferenceMountParent(action);
        if (action) {
          setActiveContainerName(findConfigReferenceContainerName(root));
        }
        if (!parent && summaryHostRef.current) {
          summaryHostRef.current.remove();
          summaryHostRef.current = null;
          setSummaryHost(null);
        }
        // While the container editor is open, one block goes under its action row.
        if (parent && (!summaryHostRef.current || !parent.contains(summaryHostRef.current))) {
          summaryHostRef.current?.parentNode?.removeChild(summaryHostRef.current);
          const summary = rootDocument.createElement('div');
          summary.dataset.test = 'config-reference-summary-host';
          parent.appendChild(summary);
          summaryHostRef.current = summary;
          setSummaryHost(summary);
        }

        // Otherwise attach one block per container card on the read-only 环境变量
        // tab. That page renders a collapsible card per container and lists `env`
        // only, so a single page-level block would describe just the first
        // container of a multi-container pod. Cards live in the Wujie iframe,
        // which is not the form root on this host `/env` shell.
        const envRoot = parent ? undefined : resolveConfigReferenceEnvRoot(collectRoots());
        if (envRoot) ensureEnvLayout(envRoot);
        const sections = envRoot ? findConfigReferenceEnvSections(envRoot) : [];
        const envDocument = envRoot
          ? (envRoot as ShadowRoot).ownerDocument || (envRoot as Document)
          : rootDocument;
        const present = new Set<string>();
        sections.forEach(section => {
          present.add(section.containerName);
          let host = envHostsRef.current.get(section.containerName);
          const currentHeading = envHeadingHostsRef.current.get(section.containerName);
          if (
            host &&
            (!section.card.contains(host) ||
              !currentHeading ||
              !section.card.contains(currentHeading))
          ) {
            // The card was re-rendered: drop the stale host and build a new one.
            host.parentNode?.removeChild(host);
            currentHeading?.remove();
            envHostsRef.current.delete(section.containerName);
            envHeadingHostsRef.current.delete(section.containerName);
            host = undefined;
          }
          if (!host) {
            host = envDocument.createElement('div');
            host.dataset.test = 'config-reference-env-host';
            // Never insert a third sibling into the native card: V3 hides its
            // last child on collapse. Both env and envFrom must share that body.
            if (!section.body.children.length) {
              section.body.dataset.configReferenceEmpty = 'true';
            } else {
              delete section.body.dataset.configReferenceEmpty;
            }
            const previousHeading = envHeadingHostsRef.current.get(section.containerName);
            previousHeading?.remove();
            const headingHost = envDocument.createElement('div');
            headingHost.dataset.test = 'config-reference-env-heading-host';
            section.body.insertBefore(headingHost, section.body.firstChild);
            envHeadingHostsRef.current.set(section.containerName, headingHost);
            section.body.appendChild(host);
            envHostsRef.current.set(section.containerName, host);
          }
        });
        envHostsRef.current.forEach((host, containerName) => {
          if (!present.has(containerName)) {
            host.parentNode?.removeChild(host);
            envHostsRef.current.delete(containerName);
            envHeadingHostsRef.current.get(containerName)?.remove();
            envHeadingHostsRef.current.delete(containerName);
          }
        });
        const nextEnvHosts = sections
          .filter(section => envHostsRef.current.has(section.containerName))
          .map(section => ({
            containerName: section.containerName,
            index: section.index,
            host: envHostsRef.current.get(section.containerName) as HTMLElement,
            headingHost: envHeadingHostsRef.current.get(section.containerName) as HTMLElement,
          }));
        setEnvHosts(previous =>
          previous.length === nextEnvHosts.length &&
          previous.every((item, position) => item.host === nextEnvHosts[position].host)
            ? previous
            : nextEnvHosts,
        );
        envScopeRef.current = findManualEnvScope(action);
        const nextNames = readManualEnvNames(envScopeRef.current) || [];
        setManualEnvNames(previous =>
          previous.length === nextNames.length &&
          previous.every((value, i) => value === nextNames[i])
            ? previous
            : nextNames,
        );
        injectConfigReferenceEntry(root, t('CONFIG_REFERENCE'), () => {
          const currentAction = findConfigReferenceAction(root);
          const currentParent = findConfigReferenceMountParent(currentAction);
          if (!currentAction || !currentParent) return;
          // A form opened through an unsupported path must never fall back to
          // early PATCH or borrow another container's references.
          if (!sessionRef.current) {
            notify.error(t('CONFIG_REFERENCE_CONTAINER_UNAVAILABLE'));
            return;
          }
          closeInline();
          setActiveContainerName(findConfigReferenceContainerName(root));
          const host = rootDocument.createElement('div');
          host.dataset.test = 'config-reference-inline-host';
          currentParent.appendChild(host);
          inlineHostRef.current = host;
          setInlineHost(host);
        });
        // A managed container has exactly one writable envFrom source. Keep
        // the native form bound but hide the duplicate list even when the
        // enhanced panel is closed (its staged draft may differ from V3).
        // Standalone/create/unmanaged forms still use the native editor.
        syncNativeEnvFromVisibility(action);
      };

      let refreshIntercepts = () => {};
      if (!editing) {
        refreshIntercepts = () => {
          removeEditListenerRef.current?.();
          const removes = collectRoots().map(editRoot =>
            installConfigReferenceNativeEdit(editRoot, () => openEditorRef.current?.(true)),
          );
          removeEditListenerRef.current = () => {
            removes.forEach(remove => remove());
          };
        };
        refreshIntercepts();
      } else {
        const handledConfirmations = new WeakSet<Event>();
        const handleConfirmation = (event: Event) => {
          if (handledConfirmations.has(event)) return;
          handledConfirmations.add(event);
          const target = resolveConfigReferenceEventTarget(event);
          const confirmation = target?.closest(
            '[data-test="confirm-ok"], [data-test="confirm-cancel"]',
          );
          const session = sessionRef.current;
          if (!session) return;
          if (confirmation) {
            const confirmed = confirmation.getAttribute('data-test') === 'confirm-ok';
            if (findConfigReferenceContainerName(root)) {
              // Validation may leave the inner editor open. Promote its draft
              // only once the native editor actually leaves that container.
              containerIntent = confirmed ? 'confirm' : 'cancel';
            } else if (confirmed) {
              session.confirmGroup();
            } else {
              session.cancelGroup();
              setDraftVersion(value => value + 1);
            }
          } else if (target?.closest('li[data-name]')) {
            // Native tab switching discards the unconfirmed subform.
            session.cancelGroup();
            containerIntent = 'cancel';
            closeInline();
            setDraftVersion(value => value + 1);
          }
        };
        // Modals can arrive after this callback. Capture every current physical
        // root and retain those exact targets for cleanup as the form moves.
        const confirmationRoots = collectRoots();
        confirmationRoots.forEach(target =>
          target.addEventListener('click', handleConfirmation, true),
        );
        removeConfirmationListenerRef.current = () => {
          confirmationRoots.forEach(target =>
            target.removeEventListener('click', handleConfirmation, true),
          );
        };
      }

      applyEntry();
      const observers: MutationObserver[] = [];
      const refreshObservers = () => {
        observers.splice(0).forEach(item => item.disconnect());
        collectRoots().forEach(target => {
          const doc = (target as ShadowRoot).ownerDocument || (target as Document);
          const Observer = doc.defaultView?.MutationObserver || MutationObserver;
          const observer = new Observer(applyEntry);
          try {
            observer.observe(target as Node, { childList: true, subtree: true });
            observers.push(observer);
          } catch {
            // Some Wujie document proxies reject observe().
          }
        });
        observerRef.current = {
          disconnect: () => observers.forEach(item => item.disconnect()),
        } as MutationObserver;
      };
      refreshObservers();

      // The action form is lazy and can replace its toolbar after the first
      // mutation. A short bounded retry closes that window without keeping a
      // timer alive for the lifetime of the page.
      let attempt = 0;
      const retryEntry = () => {
        refreshIntercepts();
        refreshObservers();
        applyEntry();
        const injected = collectRoots().some(item =>
          Boolean(item.querySelector?.(CONFIG_REFERENCE_ENTRY_SELECTOR)),
        );
        if (!injected && shouldRetryConfigReferenceInjection(attempt)) {
          attempt += 1;
          entryRetryTimerRef.current = setTimeout(retryEntry, 100);
        } else {
          entryRetryTimerRef.current = undefined;
        }
      };
      retryEntry();

      // Typing does not mutate the DOM tree, so the MutationObserver above
      // never fires for it. Capture input events to keep the conflict hints
      // in step with unsaved edits.
      const handleInput = () => {
        trackContainer();
        const action = findConfigReferenceAction(root);
        if (action) {
          setActiveContainerName(findConfigReferenceContainerName(root));
        }
        syncNativeEnvFromVisibility(action);
        const next = readManualEnvNames(envScopeRef.current) || [];
        setManualEnvNames(previous =>
          previous.length === next.length && previous.every((envName, i) => envName === next[i])
            ? previous
            : next,
        );
      };
      domRootRef.current = root;
      inputHandlerRef.current = handleInput;
      root.addEventListener('input', handleInput, true);
    },
    [cleanup, closeInline],
  );

  const afterMount = useCallback(
    (appWindow: Window) => {
      mainWindowRef.current = appWindow;
      bindRoot(appWindow, 'consolev3', Boolean(closeMainEditorRef.current));
    },
    [bindRoot],
  );
  const afterActionMount = useCallback(
    (appWindow: Window) => {
      if (sessionRef.current) bindRoot(appWindow, 'consoleV3Actions');
    },
    [bindRoot],
  );
  const afterUnmount = useCallback(() => {
    mainWindowRef.current = undefined;
    openGenerationRef.current += 1;
    openingRef.current = false;
    closeMainEditorRef.current?.();
    cleanup();
  }, [cleanup]);
  useEffect(() => {
    return () => {
      openGenerationRef.current += 1;
      openingRef.current = false;
      closeMainEditorRef.current?.();
    };
  }, [cluster, namespace, name, module]);
  const finishSession = () => {
    closeMainEditorRef.current = undefined;
    sessionRef.current = undefined;
    openingRef.current = false;
    setDraftVersion(value => value + 1);
    cleanup();
    if (mainWindowRef.current) {
      // V3 calls onCancel before destroying the Actions modal. Restore the
      // main bridge after React has removed the action layer.
      rootRetryTimerRef.current = setTimeout(() => {
        rootRetryTimerRef.current = undefined;
        if (!sessionRef.current && mainWindowRef.current) {
          bindRoot(mainWindowRef.current, 'consolev3');
        }
      }, 0);
    }
  };
  openEditorRef.current = async (preferMain = false) => {
    if (openingRef.current || sessionRef.current) return;
    openingRef.current = true;
    const generation = ++openGenerationRef.current;
    try {
      const origin = await request.get(
        workloadStore(module).getDetailUrl({ cluster, namespace, name }),
      );
      if (generation !== openGenerationRef.current) return;
      const detail = { _originData: origin, cluster, namespace, name };
      const session = createConfigReferenceDraftSession(origin);
      sessionRef.current = session;
      setDraftVersion(value => value + 1);
      const callbacks = createConfigReferenceNativeCallbacks({
        detail,
        getChanges: session.getSubmittedChanges,
        onSaved: () => {
          finishSession();
          notify.success(t('CONFIG_REFERENCE_SAVE_SUCCESS'));
          // Only after the complete native update succeeds; never reload to
          // hide a failed save or an abandoned local draft.
          window.location.reload();
        },
        onCancelled: finishSession,
        onError: () => notify.error(t('CONFIG_REFERENCE_SAVE_FAILED')),
      });
      const params = {
        action: 'workload.template.edit',
        v3Module: 'workload',
        v3StoreParams: module,
        cluster,
        namespace,
        name,
        detail,
        supportGpuSelect: true,
        ...callbacks,
      };
      const mainWindow = mainWindowRef.current;
      if (preferMain && mainWindow) {
        let close: (() => void) | undefined;
        WujieReact.bus.$emit('openMainWorkloadEditor', params, (cancel: () => void) => {
          close = cancel;
        });
        if (close) {
          closeMainEditorRef.current = close;
          bindRoot(mainWindow, 'consolev3', true);
          return;
        }
      }
      actions.open(params);
    } catch {
      if (generation !== openGenerationRef.current) return;
      closeMainEditorRef.current?.();
      finishSession();
      notify.error(t('CONFIG_REFERENCE_WORKLOAD_LOAD_ERROR'));
    }
  };
  const draftSource = useMemo(
    () => sessionRef.current?.getSource(activeContainerName || ''),
    // The session is deliberately not React state. Its revision invalidates
    // this immutable snapshot without reseeding inputs on unrelated renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeContainerName, draftVersion],
  );

  const inline = inlineHost
    ? createPortal(
        <React.Suspense fallback={<div data-test="config-reference-inline">正在加载配置引用…</div>}>
          <ConfigReferenceInline
            key={activeContainerName || 'unidentified-container'}
            cluster={cluster || ''}
            namespace={namespace || ''}
            name={name || ''}
            module={module}
            containerName={activeContainerName}
            manualEnvNames={manualEnvNames}
            workloadKind={
              module === 'deployments'
                ? 'Deployment'
                : module === 'statefulsets'
                  ? 'StatefulSet'
                  : 'DaemonSet'
            }
            onClose={closeInline}
            draftSource={draftSource}
            onApplyDraft={change => {
              sessionRef.current?.stage(change);
              setDraftVersion(value => value + 1);
            }}
          />
        </React.Suspense>,
        inlineHost,
      )
    : null;

  const dialogSummary =
    summaryHost && !inlineHost
      ? createPortal(
          <React.Suspense fallback={null}>
            <ConfigReferenceSummary
              cluster={cluster || ''}
              namespace={namespace || ''}
              name={name || ''}
              module={module}
              containerName={activeContainerName}
              refreshKey={refreshKey}
              variant="dialog"
              draftSource={draftSource}
            />
          </React.Suspense>,
          summaryHost,
        )
      : null;

  // The per-container blocks are returned in the same node the editor block uses,
  // so whatever renders `summary` renders them too.
  const containerSummaries = inlineHost
    ? []
    : envHosts.map((item, position) => (
        <React.Fragment key={`${item.containerName}-${item.index}-${position}`}>
          {createPortal(
            <React.Suspense fallback={null}>
              <ConfigReferenceSummary
                cluster={cluster || ''}
                namespace={namespace || ''}
                name={name || ''}
                module={module}
                containerName={item.containerName}
                containerIndex={item.index}
                containerCount={envHosts.length}
                refreshKey={refreshKey}
                variant="envTab"
                environmentHeadingHost={item.headingHost}
              />
            </React.Suspense>,
            item.host,
          )}
        </React.Fragment>
      ));

  const summary = [dialogSummary, ...containerSummaries];

  const openEditor = useCallback(() => {
    void openEditorRef.current?.();
  }, []);

  useEffect(() => {
    const uninstallHost = installConfigReferenceNativeEdit(document, () => {
      openEditorRef.current?.(true);
    });
    let bound = false;
    const bindIframe = () => {
      if (bound) return;
      const appWindow = getConfigReferenceWujieAppWindow(document);
      if (!appWindow) return;
      bound = true;
      bindRoot(appWindow, 'consolev3');
    };
    bindIframe();
    const observer = new MutationObserver(bindIframe);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    return () => {
      uninstallHost();
      observer.disconnect();
    };
  }, [bindRoot]);

  return {
    afterMount,
    afterUnmount,
    openEditor,
    inline: (
      <>
        {inline}
        {actions.render({ afterMount: afterActionMount })}
      </>
    ),
    summary,
  };
}
