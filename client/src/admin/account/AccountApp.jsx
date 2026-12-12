// Public account pages reached from email links: /account/set-password?token=… and /account/forgot-password.
import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useSearchParams } from 'react-router';
import { api } from '@/lib/api';
import { Button, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';

const MIN = 10;

function Shell({ title, overline, children }) {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-6 flex flex-col items-center gap-1 text-center">
          <img src="/logo.svg" alt="MAAC0" className="h-auto w-[120px] dark:invert" />
          <span className="overline mt-3">{overline}</span>
          <h1 className="text-3xl font-medium tracking-tight">{title}</h1>
        </div>
        {children}
        <p className="mt-5 text-center text-sm">
          <a href="/admin/login" className="text-muted hover:text-ink">
            ← Back to sign in
          </a>
        </p>
      </div>
    </main>
  );
}

const Alert = ({ children, tone = 'error' }) => (
  <p role={tone === 'error' ? 'alert' : 'status'} className={tone === 'error' ? 'rounded-xl border border-[#f3c4bf] bg-[#fff4f2] p-3 text-sm text-[#7a1c12]' : 'rounded-xl border border-[#cfe5a8] bg-[#f3fae4] p-3 text-sm text-[#263b20]'}>
    {children}
  </p>
);

function SetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [info, setInfo] = useState(null);
  const [linkError, setLinkError] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return setLinkError('This link is not complete. Please open the link from your email again, or copy the whole link into your browser.');
    api
      .get(`/auth/password-link?token=${encodeURIComponent(token)}`)
      .then(setInfo)
      .catch((e) => setLinkError(e.status === 410 ? e.message : 'We could not check this link. Please try again in a moment.'));
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < MIN) return setError(`Please use at least ${MIN} characters.`);
    if (password !== confirm) return setError('The two passwords are not the same. Please type them again.');
    setBusy(true);
    try {
      const res = await api.post('/auth/set-password', { token, password });
      setDone(true);
      // Full page load so the admin starts with the new session.
      window.location.assign(res.user?.home || '/admin');
    } catch (err) {
      setBusy(false);
      if (err.status === 410) setLinkError(err.message);
      else if (err.status === 429) setError('Too many attempts. Please wait a few minutes and try again.');
      else setError(err.fieldErrors?.password || err.message || 'Something went wrong. Please try again.');
    }
  };

  if (linkError)
    return (
      <Shell title="This link no longer works" overline="Set your password">
        <Seo title="Set your password" noindex />
        <div className="card grid gap-4 p-6 sm:p-7">
          <Alert>{linkError}</Alert>
          <Link to="/account/forgot-password" className="btn btn-dark w-full">
            Get a new link
          </Link>
        </div>
      </Shell>
    );
  if (!info) return <LoadingBlock className="min-h-screen" label="Checking your link…" />;
  if (done) return <LoadingBlock className="min-h-screen" label="Signing you in…" />;

  const invite = info.purpose === 'invite';
  const products = info.products?.length ? info.products.join(', ') : '';
  return (
    <Shell title={invite ? `Welcome, ${info.name.split(' ')[0]}` : 'Choose a new password'} overline={invite ? 'Set your password' : 'Forgot password'}>
      <Seo title="Set your password" noindex />
      <form onSubmit={submit} className="card grid gap-4 p-6 sm:p-7" noValidate>
        {invite && (
          <p className="text-sm">
            {products ? (
              <>
                You have been invited to add <strong>{products}</strong> to the MAAC0 website.
              </>
            ) : (
              'You have been invited to the MAAC0 website admin.'
            )}{' '}
            Choose a password to finish. You will use it with your email, <strong>{info.email}</strong>, to sign in.
          </p>
        )}
        {!invite && (
          <p className="text-sm">
            Choose a new password for <strong>{info.email}</strong>. You will be signed out everywhere else.
          </p>
        )}
        {error && <Alert>{error}</Alert>}
        <input type="email" autoComplete="username" value={info.email} readOnly hidden />
        <label className="label">
          <span>New password</span>
          <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus minLength={MIN} />
          <small className="text-xs text-muted">At least {MIN} characters. A short sentence is easy to remember and hard to guess.</small>
        </label>
        <label className="label">
          <span>Type the password again</span>
          <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </label>
        <Button type="submit" loading={busy} className="mt-1 w-full">
          {invite ? 'Set my password and sign in' : 'Save new password and sign in'}
        </Button>
      </form>
    </Shell>
  );
}

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Please enter your email address, like name@company.com.');
    setBusy(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      setMessage(res.message);
    } catch (err) {
      setError(err.status === 429 ? 'Too many requests. Please wait an hour and try again.' : err.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Forgot your password?" overline="Website admin">
      <Seo title="Forgot password" noindex />
      {message ? (
        <div className="card grid gap-4 p-6 sm:p-7">
          <Alert tone="ok">{message}</Alert>
          <p className="text-sm text-muted">No email? Check the address you typed, or ask the person who manages your team.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="card grid gap-4 p-6 sm:p-7" noValidate>
          <p className="text-sm">Type the email address you sign in with. We will email you a link to choose a new password.</p>
          {error && <Alert>{error}</Alert>}
          <label className="label">
            <span>Work email</span>
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          <Button type="submit" loading={busy} className="w-full">
            Email me a link
          </Button>
        </form>
      )}
    </Shell>
  );
}

export default function AccountApp() {
  return (
    <Routes>
      <Route path="set-password" element={<SetPassword />} />
      <Route path="forgot-password" element={<ForgotPassword />} />
      <Route path="*" element={<Navigate to="/admin/login" replace />} />
    </Routes>
  );
}
