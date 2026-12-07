/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import * as React from 'react';
import { Button, Loading } from '@kubed/components';
import styled from 'styled-components';
import WujieReact from 'wujie-react';
import {
  ACTIONS_APP,
  initialActionState,
  isDeploymentEditorStarting,
  transitionAction,
  getInitialActionHint,
} from './lifecycle';
import type { ActionState } from './lifecycle';

const { bus } = WujieReact;

interface OpenParams {
  action?: string;
  v3Module: string;
  v3StoreParams: Record<string, any> | string;

  [key: string]: any;
}

interface ActionLifecycles {
  afterMount?: (appWindow: Window) => void;
}

const ACTIONS_LAYER_STYLE: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 2000,
  width: '100%',
  height: '100%',
  background: 'transparent',
  pointerEvents: 'auto',
};

const StartupBackdrop = styled.div`
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  background: rgba(36, 46, 66, 0.65);
`;

const StartupCard = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: 300px;
  max-width: calc(100vw - 48px);
  padding: 24px;
  border-radius: 8px;
  background: ${({ theme }) => theme.palette.background};
  color: ${({ theme }) => theme.palette.accents_8};
  box-shadow: 0 8px 24px rgba(36, 46, 66, 0.2);
`;

const STARTUP_TIMEOUT_MS = 45000;

/** The Actions child emits loadCompleted only after its action registry is ready. */
export const useV3action = () => {
  const [state, setState] = React.useState<ActionState>(initialActionState);
  const stateRef = React.useRef<ActionState>(initialActionState);
  const generationRef = React.useRef(0);
  const layerRef = React.useRef<HTMLDivElement>(null);
  const appWindowRef = React.useRef<Window>();
  const lifecyclesRef = React.useRef<ActionLifecycles>();
  const timerRef = React.useRef<number>();

  const clearTimer = () => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  };

  const advance = (event: Parameters<typeof transitionAction>[1]) => {
    const next = transitionAction(stateRef.current, event);
    if (next === stateRef.current) return next;
    stateRef.current = next;
    if (next.phase === 'idle' || next.phase === 'open') clearTimer();
    if (next.phase === 'idle') appWindowRef.current = undefined;
    setState(next);
    return next;
  };

  React.useEffect(() => {
    const onReady = (name: string) => {
      const previous = stateRef.current;
      const appWindow = appWindowRef.current;
      const layer = layerRef.current;
      const root = layer?.querySelector('wujie-app')?.shadowRoot?.querySelector('#root');
      const frame = layer?.querySelector<HTMLIFrameElement>('iframe');
      const current = Boolean(
        appWindow && (root || frame?.contentDocument?.querySelector('#root')),
      );
      const next = advance({ type: 'ready', name, current });
      if (previous !== next && next.phase === 'opening' && appWindow) {
        lifecyclesRef.current?.afterMount?.(appWindow);
        bus.$emit('triggerAction', next.request.action, next.request.restParams);
      }
    };
    const onActionModal = (open?: boolean) => {
      advance({ type: 'modal', open: Boolean(open) });
    };
    bus.$on('loadCompleted', onReady);
    bus.$on('v3ActionModal', onActionModal);
    return () => {
      clearTimer();
      bus.$off('loadCompleted', onReady);
      bus.$off('v3ActionModal', onActionModal);
    };
  }, []);

  const open = (params: OpenParams) => {
    const { action = 'workload.template.edit', ...restParams } = params;
    const previous = stateRef.current;
    if (previous.phase === 'idle') generationRef.current += 1;
    const next = advance({ type: 'open', request: { action, restParams } });
    if (previous === next) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => advance({ type: 'timeout' }), STARTUP_TIMEOUT_MS);
  };

  const cancelStartup = () => {
    const previous = stateRef.current;
    const next = advance({ type: 'cancel' });
    if (previous !== next && 'request' in previous) previous.request.restParams.onCancel?.();
  };

  const openingDeploymentEditor = isDeploymentEditorStarting(state);

  React.useEffect(() => {
    if (!openingDeploymentEditor) return;

    // The detail page is still interactive until the editor itself opens.
    // Discard an abandoned open before continuing the user's next interaction.
    const interrupt = (event: Event) => {
      if (!isDeploymentEditorStarting(stateRef.current)) return;
      if (event.target instanceof Node && layerRef.current?.contains(event.target)) return;
      cancelStartup();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') interrupt(event);
    };
    const handleClick = (event: MouseEvent) => {
      if (event.detail === 0) interrupt(event);
    };
    document.addEventListener('pointerdown', interrupt, true);
    document.addEventListener('keydown', handleKey, true);
    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('pointerdown', interrupt, true);
      document.removeEventListener('keydown', handleKey, true);
      document.removeEventListener('click', handleClick, true);
    };
  }, [openingDeploymentEditor]);

  const rememberWindow = (appWindow: Window) => {
    appWindowRef.current = appWindow;
  };

  const render = (lifecycles?: ActionLifecycles) => {
    lifecyclesRef.current = lifecycles;
    if (state.phase === 'idle') return null;
    const hidden = state.phase === 'cancelled' || openingDeploymentEditor;
    return (
      <div
        ref={layerRef}
        data-test="console-v3-actions-layer"
        aria-hidden={hidden || undefined}
        style={{
          ...ACTIONS_LAYER_STYLE,
          visibility: hidden ? 'hidden' : 'visible',
          pointerEvents: hidden ? 'none' : 'auto',
        }}
      >
        <style>{`[data-test="console-v3-actions-layer"] wujie-app,[data-test="console-v3-actions-layer"] iframe{width:100%!important;height:100%!important;background:transparent;border:0}`}</style>
        <WujieReact
          key={generationRef.current}
          width="100%"
          height="100%"
          name={ACTIONS_APP}
          props={{ actions: true, name: ACTIONS_APP, initialAction: getInitialActionHint(state) }}
          url={`//${window.location.host}/consolev3/dashboard`}
          sync={false}
          attrs={{ style: 'background:transparent;border:none;' }}
          beforeLoad={rememberWindow}
          beforeMount={rememberWindow}
          afterMount={rememberWindow}
        />
        {!hidden && state.phase !== 'open' && (
          <StartupBackdrop data-test="console-v3-actions-startup">
            <StartupCard
              role="dialog"
              aria-modal="true"
              aria-label={t(state.phase === 'failed' ? 'FAILED' : 'LOADING')}
            >
              {state.phase === 'failed' ? (
                <span role="alert">{t('FAILED')}</span>
              ) : (
                <>
                  <Loading size={32} />
                  <span role="status">{t('LOADING')}</span>
                </>
              )}
              <Button onClick={cancelStartup}>{t('CLOSE')}</Button>
            </StartupCard>
          </StartupBackdrop>
        )}
      </div>
    );
  };
  return { open, render };
};
