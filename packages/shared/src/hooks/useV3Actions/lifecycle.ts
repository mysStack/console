/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

export const ACTIONS_APP = 'consoleV3Actions';

export interface PendingAction {
  action: string;
  restParams: Record<string, any>;
}

export type ActionState =
  | { phase: 'idle' | 'cancelled' }
  | { phase: 'loading' | 'opening' | 'open' | 'failed'; request: PendingAction };

type ActionEvent =
  | { type: 'open'; request: PendingAction }
  | { type: 'ready'; name: string; current: boolean }
  | { type: 'modal'; open: boolean }
  | { type: 'cancel' }
  | { type: 'timeout' };

export const initialActionState: ActionState = { phase: 'idle' };

// The child may load a smaller registry for this exact action. Older child
// builds ignore the hint, and the real action request still uses the existing bus.
export function getInitialActionHint(state: ActionState): string | undefined {
  return 'request' in state && state.request.action === 'workload.template.edit'
    ? state.request.action
    : undefined;
}

export function isDeploymentEditorStarting(state: ActionState): boolean {
  if (state.phase !== 'loading' && state.phase !== 'opening') return false;
  const { action, restParams } = state.request;
  return (
    action === 'workload.template.edit' &&
    restParams.v3Module === 'workload' &&
    restParams.v3StoreParams === 'deployments'
  );
}

export function transitionAction(state: ActionState, event: ActionEvent): ActionState {
  switch (event.type) {
    case 'open':
      return state.phase === 'idle' || state.phase === 'cancelled'
        ? { phase: 'loading', request: event.request }
        : state;
    case 'ready':
      if (event.name !== ACTIONS_APP || !event.current) return state;
      if (state.phase === 'cancelled') return initialActionState;
      return state.phase === 'loading' ? { ...state, phase: 'opening' } : state;
    case 'modal':
      if (state.phase === 'opening' && event.open) return { ...state, phase: 'open' };
      if ((state.phase === 'opening' || state.phase === 'open') && !event.open)
        return initialActionState;
      return state;
    case 'cancel':
      // Keep a cancelled bootstrap mounted until it finishes. A rapid reopen
      // can reuse that same in-flight instance without racing a second startApp.
      if (state.phase === 'loading') return { phase: 'cancelled' };
      if (state.phase === 'opening' || state.phase === 'failed') return initialActionState;
      return state;
    case 'timeout':
      if (state.phase === 'cancelled') return initialActionState;
      return state.phase === 'loading' || state.phase === 'opening'
        ? { ...state, phase: 'failed' }
        : state;
  }
}
