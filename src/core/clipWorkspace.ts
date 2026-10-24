import { useStore } from './store';
import { closeCustomWorkspace } from './customWorkspace';

export function openClipWorkspace() {
  const mode = useStore.getState().workspaceMode;
  if (mode === 'clips') return;
  if (mode === 'custom') closeCustomWorkspace();
  useStore.setState({ workspaceMode: 'clips', tool: null, axesTool: null, picks: [], notice: null });
}

export function closeClipWorkspace() {
  if (useStore.getState().workspaceMode !== 'clips') return;
  useStore.setState({ workspaceMode: 'drawing', notice: null });
}
