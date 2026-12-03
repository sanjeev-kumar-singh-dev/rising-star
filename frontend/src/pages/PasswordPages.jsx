import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import Logo from '../components/Logo.jsx';
import Field from '../components/Field.jsx';
import { useToast } from '../context/ToastContext.jsx';

const Shell = ({ title, subtitle, children }) => (
  <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-4">
    <div className="w-full max-w-md">
      <div className="mb-6 flex justify-center"><Logo size={48} light /></div>
      <div className="card space-y-4 p-6">
        <div><h1 className="text-xl font-bold">{title}</h1><p className="text-sm text-slate-500">{subtitle}</p></div>
        {children}
        <div className="text-center text-sm"><Link to="/login" className="text-brand-700 hover:underline">Back to sign in</Link></div>
      </div>
    </div>
  </div>
);

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try { await api.post('/auth/forgot-password', { email }); setDone(true); }
    catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  };

  return (
    <Shell title="Forgot password" subtitle="We'll send a reset link to your email">
      {done ? (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-3 text-sm text-green-800">If that email exists, a reset link has been sent. (In development, the link is printed in the backend console.)</div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (pw !== pw2) return setError('Passwords do not match');
    setBusy(true);
    try {
      await api.post('/auth/reset-password', { token: params.get('token') || '', new_password: pw });
      toast.success('Password reset. Please sign in.');
      navigate('/login');
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  };

  return (
    <Shell title="Reset password" subtitle="Choose a new password">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <Field label="New password" hint="Min 8 characters, with a letter and a number"><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Field label="Confirm password"><input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Reset password'}</button>
      </form>
    </Shell>
  );
}
