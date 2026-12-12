import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { Button, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';
import { useAuth } from './providers';
import { Logo } from './Layout';

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from && location.state.from.startsWith('/admin') && location.state.from !== '/admin/login' ? location.state.from : '/admin';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <LoadingBlock className="min-h-screen" />;
  if (user) return <Navigate to={from} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : err.status === 401 || err.status === 400 ? 'Incorrect email or password.' : err.message || 'We could not sign you in. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <Seo title="Sign in" noindex />
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex flex-col items-center gap-1 text-center">
          <Logo className="w-[120px]" />
          <span className="overline mt-3">Website admin</span>
          <h1 className="text-3xl font-medium tracking-tight">Sign in to manage your website</h1>
        </div>
        <form onSubmit={submit} className="card grid gap-4 p-6 sm:p-7" noValidate>
          {error && (
            <p role="alert" className="rounded-xl border border-[#f3c4bf] bg-[#fff4f2] p-3 text-sm text-[#7a1c12]">
              {error}
            </p>
          )}
          <label className="label">
            <span>Work email</span>
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          <label className="label">
            <span>Password</span>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <p className="-mt-2 text-right text-xs">
            <a href="/account/forgot-password" className="text-muted underline hover:text-ink">
              Forgot password?
            </a>
          </p>
          <Button type="submit" loading={busy} className="mt-1 w-full">
            Sign in
          </Button>
          <p className="text-center text-xs text-muted">Only for our team. Changes you make are recorded.</p>
        </form>
        <p className="mt-5 text-center text-sm">
          <a href="/" className="text-muted hover:text-ink">
            ← Back to website
          </a>
        </p>
      </div>
    </main>
  );
}
