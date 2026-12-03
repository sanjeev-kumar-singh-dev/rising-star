import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { errMsg } from '../api/client';
import Logo from '../components/Logo.jsx';
import Field from '../components/Field.jsx';

const DEMO = [
  ['Principal', 'principal@risingstar.edu', 'Admin@123'],
  ['Office Admin', 'office@risingstar.edu', 'Admin@123'],
  ['Teacher', 'anita@risingstar.edu', 'Teacher@123'],
  ['Parent', 'parent@risingstar.edu', 'Parent@123'],
  ['Student', 'aarav@risingstar.edu', 'Student@123'],
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email || !form.password) return setError('Enter your email and password');
    setBusy(true);
    try {
      await login(form.email.trim(), form.password);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Logo size={48} light /></div>
        <form onSubmit={submit} className="card space-y-4 p-6" noValidate>
          <div>
            <h1 className="text-xl font-bold text-slate-800">Sign in</h1>
            <p className="text-sm text-slate-500">Access your school portal</p>
          </div>
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
          <Field label="Email">
            <input className="input" type="email" autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@risingstar.edu" />
          </Field>
          <Field label="Password">
            <div className="relative">
              <input className="input pr-10" type={show ? 'text' : 'password'} autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label="Toggle password">
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </Field>
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <div className="text-center text-sm"><Link to="/forgot-password" className="text-brand-700 hover:underline">Forgot password?</Link></div>
        </form>

        <div className="mt-4 rounded-xl bg-white/10 p-3 text-xs text-brand-100">
          <div className="mb-2 font-semibold uppercase tracking-wide text-gold-400">Demo accounts (click to fill)</div>
          <div className="flex flex-wrap gap-2">
            {DEMO.map(([role, email, password]) => (
              <button key={role} type="button" onClick={() => setForm({ email, password })} className="rounded-full bg-white/15 px-3 py-1 hover:bg-white/25">{role}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
