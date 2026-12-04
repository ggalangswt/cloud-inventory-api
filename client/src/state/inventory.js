export const initialRead = { rows: null, loading: true, error: '' };
export function readReducer(state, event) {
  switch (event.type) {
    case 'loading': return { ...state, loading: true, error: '' };
    case 'success': return { rows: event.rows, loading: false, error: '' };
    case 'error': return { ...state, loading: false, error: event.error };
    default: return state;
  }
}

export function tableView(state, full, filtered) {
  if (state.rows?.length) return 'rows';
  if (state.loading) return 'loading';
  if (state.error || !state.rows) return 'error';
  if (filtered) return 'no-match';
  return full.rows?.length === 0 && !full.loading && !full.error ? 'empty' : 'error';
}

// Abort plus epoch checks protect against fetchers that finish despite abort.
export function createReadGate() {
  let epoch = 0;
  let controller;
  return {
    invalidate() { epoch++; controller?.abort(); },
    start() {
      controller?.abort();
      controller = new AbortController();
      const current = ++epoch;
      return { signal: controller.signal, isCurrent: () => current === epoch };
    },
  };
}
