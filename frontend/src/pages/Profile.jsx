import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg, setAccessToken } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Field from '../components/Field.jsx';
import Loader from '../components/Loader.jsx';
import Avatar from '../components/Avatar.jsx';

const ROLE_LABEL = { SUPER_ADMIN: 'Principal', ADMIN: 'Office Admin', TEACHER: 'Teacher', STUDENT: 'Student', PARENT: 'Parent' };

export default function Profile() {
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [me, setMe] = useState(null);
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/auth/me').then((r) => setMe(r.data.data)).catch((e) => toast.error(errMsg(e))); }, []); // eslint-disable-line

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (f.new_password !== f.confirm) return setError('New passwords do not match');
    setBusy(true);
    try {
      await api.post('/auth/change-password', { current_password: f.current_password, new_password: f.new_password });
      toast.success('Password changed. Please sign in again.');
      setAccessToken(null);
      await logout();
      navigate('/login');
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  };

  if (!me) return <Loader />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold text-slate-800">My Profile</h1>
      <div className="card flex items-center gap-4 p-5">
        <Avatar user={me} size={64} />
        <div>
          <div className="text-lg font-bold">{me.name}</div>
          <div className="text-sm text-slate-500">{me.email}</div>
          <span className="badge mt-1 bg-brand-50 text-brand-700">{ROLE_LABEL[me.role]}</span>
        </div>
      </div>

      {me.student && <div className="card p-5 text-sm"><b>{me.student.class.name} – Section {me.student.section.name}</b> · Admission No {me.student.admission_no}</div>}
      {me.teacher && <div className="card p-5 text-sm">Employee No <b>{me.teacher.employee_no}</b> · {me.teacher.qualification || 'Qualification not set'}</div>}
      {me.children?.length > 0 && (
        <div className="card p-5 text-sm"><div className="mb-2 font-semibold">My children</div>
          {me.children.map((c) => <div key={c.id} className="py-1">{c.user.name} – {c.class.name} {c.section.name}</div>)}
        </div>
      )}

      <form onSubmit={submit} className="card space-y-4 p-5" noValidate>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Change password</h2>
        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
        <Field label="Current password"><input className="input" type="password" autoComplete="current-password" value={f.current_password} onChange={set('current_password')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New password" hint="Min 8 characters, with a letter and a number"><input className="input" type="password" autoComplete="new-password" value={f.new_password} onChange={set('new_password')} /></Field>
          <Field label="Confirm new password"><input className="input" type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} /></Field>
        </div>
        <p className="text-xs text-slate-400">You will be signed out on all devices after changing your password.</p>
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button>
      </form>
    </div>
  );
}
