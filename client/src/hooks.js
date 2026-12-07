import {useCallback, useEffect, useState} from 'react';
import {api} from './api.js';

// Loads a GET route. Pass null to skip. `keep` shows the previous result while the next one loads.
export function useApi(path, {keep = false} = {}) {
  const [state, setState] = useState({path: null, data: null, error: null});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    api(path, {signal: controller.signal}).then(
      data => setState({path, data, error: null}),
      error => {
        if (error.name !== 'AbortError') setState({path, data: null, error});
      }
    );
    return () => controller.abort();
  }, [path, version]);

  const current = state.path === path;
  return {
    data: current || keep ? state.data : null,
    error: current ? state.error : null,
    loading: Boolean(path) && !current,
    reload: useCallback(() => setVersion(value => value + 1), [])
  };
}
