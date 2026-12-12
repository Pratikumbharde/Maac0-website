import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { hasPerm } from './lib';
import { Modal } from './ui';
import { Button } from '@/components/ui';

/* ---------------- Auth ---------------- */
const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, permissions: [], loading: true });

  const refresh = useCallback(async () => {
    try {
      const me = await api.get('/auth/me');
      setState({ user: me.user, permissions: me.permissions || [], loading: false });
    } catch {
      setState({ user: null, permissions: [], loading: false });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    setState({ user: res.user, permissions: res.permissions || [], loading: false });
    return res;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setState({ user: null, permissions: [], loading: false });
    }
  }, []);

  /** Called when any request returns 401 (session expired). */
  const expire = useCallback(() => setState({ user: null, permissions: [], loading: false }), []);

  const can = useCallback((perm) => hasPerm(state.permissions, perm), [state.permissions]);

  const value = useMemo(() => ({ ...state, refresh, login, logout, expire, can }), [state, refresh, login, logout, expire, can]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);

/* ---------------- Toasts ---------------- */
const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);
  const push = useCallback((kind, message) => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, kind, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 3500);
  }, []);
  const api_ = useMemo(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', typeof m === 'string' ? m : m?.message || 'Something went wrong. Please try again.'),
      info: (m) => push('info', m),
    }),
    [push],
  );
  return (
    <ToastCtx.Provider value={api_}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-[min(380px,calc(100vw-32px))] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-lg ${
              t.kind === 'error' ? 'border-[#f3c4bf] bg-[#fff4f2] text-[#7a1c12]' : 'border-white bg-[#202522] text-white'
            }`}
          >
            <span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] ${t.kind === 'error' ? 'bg-[#b42318] text-white' : 'bg-lime text-on-lime'}`}>
              {t.kind === 'error' ? '!' : '✓'}
            </span>
            <span className="flex-1">{t.message}</span>
            <button className="opacity-70 hover:opacity-100" aria-label="Dismiss" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------------- Confirm dialog ---------------- */
const ConfirmCtx = createContext(null);

export function ConfirmProvider({ children }) {
  const [req, setReq] = useState(null);
  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        setReq({ title: 'Are you sure?', confirmLabel: 'Yes, continue', danger: false, ...(typeof opts === 'string' ? { message: opts } : opts), resolve });
      }),
    [],
  );
  const close = (v) => {
    req?.resolve(v);
    setReq(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      {req && (
        <Modal title={req.title} onClose={() => close(false)} size="sm">
          {req.message && <p className="text-muted">{req.message}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant={req.danger ? 'danger' : 'dark'} onClick={() => close(true)} autoFocus>
              {req.confirmLabel}
            </Button>
          </div>
        </Modal>
      )}
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

/* ---------------- Reference options (/admin/options) ---------------- */
const OptionsCtx = createContext(null);

export function OptionsProvider({ children }) {
  const [state, setState] = useState({ data: null, loading: false, error: null });
  const inflight = useRef(null);
  const load = useCallback((force) => {
    if (inflight.current && !force) return inflight.current;
    setState((s) => ({ ...s, loading: true }));
    inflight.current = api
      .get('/admin/options')
      .then((data) => {
        setState({ data, loading: false, error: null });
        return data;
      })
      .catch((error) => {
        setState((s) => ({ ...s, loading: false, error }));
        inflight.current = null;
      });
    return inflight.current;
  }, []);
  const value = useMemo(() => ({ ...state, load, refresh: () => load(true) }), [state, load]);
  return <OptionsCtx.Provider value={value}>{children}</OptionsCtx.Provider>;
}

/** Returns the options payload, loading it on first use. */
export function useOptions() {
  const ctx = useContext(OptionsCtx);
  useEffect(() => {
    if (!ctx.data && !ctx.loading && !ctx.error) ctx.load();
  }, [ctx]);
  return ctx;
}
