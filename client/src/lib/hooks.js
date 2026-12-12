import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/**
 * useApi('/public/products?x=1') → { data, error, loading, reload, setData }
 * Pass null as path to skip. Aborts stale requests on change/unmount.
 */
export function useApi(path, { keepPrevious = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: !!path });
  const [tick, setTick] = useState(0);
  const ctrl = useRef();

  useEffect(() => {
    if (!path) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState((s) => ({ data: keepPrevious ? s.data : null, error: null, loading: true }));
    api
      .get(path, { signal: c.signal })
      .then((data) => !c.signal.aborted && setState({ data, error: null, loading: false }))
      .catch((error) => !c.signal.aborted && setState((s) => ({ data: s.data, error, loading: false })));
    return () => c.abort();
  }, [path, tick, keepPrevious]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })), []);
  return { ...state, reload, setData };
}

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
