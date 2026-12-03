import { useState } from 'react';
import { Copy, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import api, { errMsg } from '../api/client';
import useList, { useDebounced } from '../hooks/useList.js';
import DataTable from '../components/DataTable.jsx';
import Modal from '../components/Modal.jsx';
import Field from '../components/Field.jsx';
import Avatar from '../components/Avatar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const EMPTY = { name: '', email: '', phone: '', qualification: '', joining_date: '', salary: '', address: '' };

function TeacherForm({ teacher, onSaved, onClose }) {
  const toast = useToast();
  const editing = !!teacher;
  const [f, setF] = useState(editing ? {
    ...EMPTY, name: teacher.user.name, phone: teacher.user.phone || '', qualification: teacher.qualification || '',
    joining_date: teacher.joining_date || '', salary: teacher.salary ?? '', address: teacher.address || '',
  } : EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (f.name.trim().length < 2) return setError('Name is required');
    if (!editing && !/^\S+@\S+\.\S+$/.test(f.email)) return setError('Enter a valid email');
    const body = {
      name: f.name.trim(), phone: f.phone || null, qualification: f.qualification || null,
      joining_date: f.joining_date || null, salary: f.salary === '' ? null : Number(f.salary), address: f.address || null,
    };
    if (!editing) body.email = f.email.trim();
    setBusy(true);
    try {
      const { data } = editing ? await api.put(`/teachers/${teacher.id}`, body) : await api.post('/teachers', body);
      toast.success(data.message);
      onSaved(editing ? null : data.data.credentials);
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name *"><input className="input" value={f.name} onChange={set('name')} /></Field>
        {!editing && <Field label="Login email *"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>}
        <Field label="Phone"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Qualification"><input className="input" value={f.qualification} onChange={set('qualification')} /></Field>
        <Field label="Joining date"><input className="input" type="date" value={f.joining_date} onChange={set('joining_date')} /></Field>
        <Field label="Monthly salary (₹)"><input className="input" type="number" min="0" value={f.salary} onChange={set('salary')} /></Field>
      </div>
      <Field label="Address"><input className="input" value={f.address} onChange={set('address')} /></Field>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add teacher'}</button>
      </div>
    </form>
  );
}

export default function Teachers() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [searchText, setSearchText] = useState('');
  const [sort, setSort] = useState({ sort_by: 'name', order: 'asc' });
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const search = useDebounced(searchText);
  const { rows, meta, loading, error, reload } = useList('/teachers', { search, ...sort, page, limit: 10 });

  const onSort = (key) => setSort((s) => ({ sort_by: key, order: s.sort_by === key && s.order === 'asc' ? 'desc' : 'asc' }));
  const deactivate = async (t) => {
    if (!window.confirm(`Deactivate ${t.user.name}? They will no longer be able to log in.`)) return;
    try { await api.delete(`/teachers/${t.id}`); toast.success('Teacher deactivated'); reload(); } catch (e) { toast.error(errMsg(e)); }
  };

  const columns = [
    { key: 'name', label: 'Teacher', sortable: true, render: (t) => (
      <div className="flex items-center gap-3"><Avatar user={t.user} /><div><div className="font-medium">{t.user.name}</div><div className="text-xs text-slate-500">{t.user.email}</div></div></div>) },
    { key: 'employee_no', label: 'Employee No', sortable: true },
    { key: 'qualification', label: 'Qualification', render: (t) => t.qualification || '—' },
    { key: 'joining_date', label: 'Joined', sortable: true, render: (t) => t.joining_date || '—' },
    ...(isAdmin ? [{ key: 'salary', label: 'Salary', render: (t) => (t.salary != null ? `₹${Number(t.salary).toLocaleString('en-IN')}` : '—') }] : []),
    { key: 'status', label: 'Status', render: (t) => <span className={`badge ${t.user.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600'}`}>{t.user.is_active ? 'Active' : 'Inactive'}</span> },
    ...(isAdmin ? [{ key: 'actions', label: '', className: 'text-right', render: (t) => (
      <div className="flex justify-end gap-1">
        <button className="btn-outline btn-sm" onClick={() => setModal({ type: 'form', teacher: t })}><Pencil size={14} /></button>
        {t.user.is_active && <button className="btn-outline btn-sm text-red-600" onClick={() => deactivate(t)}><Trash2 size={14} /></button>}
      </div>) }] : []),
  ];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">Teachers</h1>
        {isAdmin && <button className="btn-primary" onClick={() => setModal({ type: 'form' })}><Plus size={16} /> Add teacher</button>}
      </div>
      <div className="relative mb-4 max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className="input pl-9" placeholder="Search name, email, employee no…" value={searchText} onChange={(e) => { setSearchText(e.target.value); setPage(1); }} />
      </div>
      <DataTable columns={columns} rows={rows} loading={loading} error={error} sort={sort} onSort={onSort} meta={meta} onPage={setPage} emptyText="No teachers found." />

      <Modal open={modal?.type === 'form'} title={modal?.teacher ? 'Edit teacher' : 'Add teacher'} onClose={() => setModal(null)} wide>
        {modal?.type === 'form' && <TeacherForm teacher={modal.teacher} onClose={() => setModal(null)}
          onSaved={(creds) => { reload(); setModal(creds ? { type: 'creds', creds } : null); }} />}
      </Modal>
      <Modal open={modal?.type === 'creds'} title="Login credentials" onClose={() => setModal(null)}>
        {modal?.type === 'creds' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Share these details with the teacher now. <b>They will not be shown again.</b></p>
            <pre className="rounded-lg bg-slate-900 p-4 text-sm text-green-300">{`email: ${modal.creds.email}\npassword: ${modal.creds.password}`}</pre>
            <div className="flex justify-end gap-2">
              <button className="btn-outline" onClick={() => { navigator.clipboard?.writeText(`email: ${modal.creds.email}\npassword: ${modal.creds.password}`); toast.success('Copied'); }}><Copy size={14} /> Copy</button>
              <button className="btn-primary" onClick={() => setModal(null)}>Done</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
