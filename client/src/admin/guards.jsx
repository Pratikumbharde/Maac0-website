import { useEffect } from 'react';
import { ErrorState, LoadingBlock } from '@/components/ui';
import { useAuth } from './providers';

export function Forbidden() {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center" role="alert">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#f6dcd8] text-xl text-[#7a1c12]" aria-hidden="true">
        ⊘
      </span>
      <h1 className="mt-3 text-xl font-semibold">You don’t have access to this page</h1>
      <p className="mt-1 text-muted">
        Your account is not allowed to open this part of the admin. Ask the person who manages your team (a Super Admin) to give you access.
      </p>
    </div>
  );
}

/** Render children only when the user holds `perm`. */
export function Guard({ perm, children }) {
  const { can } = useAuth();
  return can(perm) ? children : <Forbidden perm={perm} />;
}

/** Error display that understands 401 (session expired) and 403. */
export function AdminError({ error, onRetry }) {
  const { expire } = useAuth();
  useEffect(() => {
    if (error?.status === 401) expire();
  }, [error, expire]);
  if (!error) return null;
  if (error.status === 401) return <LoadingBlock label="You were signed out. Taking you to the sign-in page…" />;
  if (error.status === 403) return <Forbidden />;
  return <ErrorState error={error} onRetry={onRetry} />;
}

/** Wrap an async action: handles 401 by expiring the session and returns the error otherwise. */
export function useAuthAware() {
  const { expire } = useAuth();
  return (err) => {
    if (err?.status === 401) expire();
    return err;
  };
}
