import { useEffect, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2, Upload, FileText, Copy } from 'lucide-react';
import api, { errMsg } from '../api/client';
import useList, { useDebounced } from '../hooks/useList.js';
import DataTable from '../components/DataTable.jsx';
import Modal from '../components/Modal.jsx';
import Field from '../components/Field.jsx';
import Avatar from '../components/Avatar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const STATUS_STYLE = {
  ACTIVE: 'bg-green-100 text-green-700', TRANSFERRED: 'bg-amber-100 text-amber-700',
  PASSED_OUT: 'bg-blue-100 text-blue-700', INACTIVE: 'bg-slate-200 text-slate-600',
};

const EMPTY = { name: '', email: '', phone: '', gender: '', dob: '', class_id: '', section_id: '', roll_no: '', blood_group: '', address: '', parent_name: '', parent_email: '', parent_phone: '' };

function StudentForm({ student, classes, onSaved, onClose }) {
  const toast = useToast();
  const editing = !!student;
  const [f, setF] = useState(editing ? {
    ...EMPTY, name: student.user.name, phone: student.user.phone || '', gender: student.gender || '', dob: student.dob || '',
    class_id: String(student.class_id), section_id: String(student.section_id), roll_no: student.roll_no ?? '',
    blood_group: student.blood_group || '', address: student.address || '',
  } : EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'class_id' ? { section_id: '' } : {}) }));
  const sections = classes.find((c) => String(c.id) === String(f.class_id))?.sections || [];

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (f.name.trim().length < 2) return setError('Name is required');
    if (!editing && !/^\S+@\S+\.\S+$/.test(f.email)) return setError('Enter a valid email');
    if (!f.class_id || !f.section_id) return setError('Select a class and section');

    const body = {
      name: f.name.trim(), phone: f.phone || null, gender: f.gender || null, dob: f.dob || null,
      class_id: Number(f.class_id), section_id: Number(f.section_id),
      roll_no: f.roll_no ? Number(f.roll_no) : null, blood_group: f.blood_group || null, address: f.address || null,
    };
    if (!editing) {
      body.email = f.email.trim();
      if (f.parent_name && f.parent_email) body.parent = { name: f.parent_name, email: f.parent_email, phone: f.parent_phone || null };
    }
    setBusy(true);
    try {
      const { data } = editing ? await api.put(`/students/${student.id}`, body) : await api.post('/students', body);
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
        <Field label="Class *">
          <select className="input" value={f.class_id} onChange={set('class_id')}>
            <option value="">Select…</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Section *">
          <select className="input" value={f.section_id} onChange={set('section_id')} disabled={!f.class_id}>
            <option value="">Select…</option>{sections.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.students}/{s.capacity})</option>)}
          </select>
        </Field>
        <Field label="Gender">
          <select className="input" value={f.gender} onChange={set('gender')}><option value="">—</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option></select>
        </Field>
        <Field label="Date of birth"><input className="input" type="date" value={f.dob} onChange={set('dob')} /></Field>
        <Field label="Roll no"><input className="input" type="number" min="1" value={f.roll_no} onChange={set('roll_no')} /></Field>
        <Field label="Blood group"><input className="input" maxLength={5} value={f.blood_group} onChange={set('blood_group')} /></Field>
        <Field label="Phone"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Address"><input className="input" value={f.address} onChange={set('address')} /></Field>
      </div>
      {!editing && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Parent / guardian (optional – creates a parent login)</div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Name"><input className="input" value={f.parent_name} onChange={set('parent_name')} /></Field>
            <Field label="Email"><input className="input" type="email" value={f.parent_email} onChange={set('parent_email')} /></Field>
            <Field label="Phone"><input className="input" value={f.parent_phone} onChange={set('parent_phone')} /></Field>
          </div>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Admit student'}</button>
      </div>
    </form>
  );
}

function Credentials({ creds, onClose }) {
  const toast = useToast();
  const text = Object.entries(creds).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join('\n');
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Share these login details with the family now. <b>They will not be shown again.</b></p>
      <pre className="whitespace-pre-wrap rounded-lg bg-slate-900 p-4 text-sm text-green-300">{text}</pre>
      <div className="flex justify-end gap-2">
        <button className="btn-outline" onClick={() => { navigator.clipboard?.writeText(text); toast.success('Copied'); }}><Copy size={14} /> Copy</button>
        <button className="btn-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

function StudentDetail({ id, canEdit, onChanged }) {
  const toast = useToast();
  const [s, setS] = useState(null);
  const load = () => api.get(`/students/${id}`).then((r) => setS(r.data.data)).catch((e) => toast.error(errMsg(e)));
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  const upload = async (url, field, file, extra = {}) => {
    const fd = new FormData();
    fd.append(field, file);
    Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
    try { await api.post(url, fd); toast.success('Uploaded'); load(); onChanged(); } catch (e) { toast.error(errMsg(e)); }
  };
  const delDoc = async (docId) => {
    try { await api.delete(`/students/${id}/documents/${docId}`); load(); } catch (e) { toast.error(errMsg(e)); }
  };

  if (!s) return <div className="py-8 text-center text-sm text-slate-500">Loading…</div>;
  const Row = ({ k, v }) => <div className="flex justify-between border-b border-slate-100 py-2 text-sm"><span className="text-slate-500">{k}</span><span className="font-medium">{v || '—'}</span></div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <Avatar user={s.user} size={72} />
        <div className="flex-1">
          <div className="text-lg font-bold">{s.user.name}</div>
          <div className="text-sm text-slate-500">{s.class.name} – {s.section.name} · {s.admission_no}</div>
          <span className={`badge mt-1 ${STATUS_STYLE[s.status]}`}>{s.status}</span>
        </div>
        {canEdit && (
          <label className="btn-outline btn-sm cursor-pointer"><Upload size={14} /> Photo
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files[0] && upload(`/students/${id}/photo`, 'photo', e.target.files[0])} />
          </label>
        )}
      </div>
      <div className="grid gap-x-8 sm:grid-cols-2">
        <Row k="Email" v={s.user.email} /><Row k="Phone" v={s.user.phone} /><Row k="Gender" v={s.gender} /><Row k="Date of birth" v={s.dob} />
        <Row k="Blood group" v={s.blood_group} /><Row k="Roll no" v={s.roll_no} /><Row k="Address" v={s.address} />
        <Row k="Parent" v={s.parent ? `${s.parent.user.name} (${s.parent.user.email})` : null} />
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Documents</h4>
          {canEdit && (
            <label className="btn-outline btn-sm cursor-pointer"><Plus size={14} /> Add
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={(e) => {
                const file = e.target.files[0];
                if (file) { const title = window.prompt('Document title', file.name); if (title) upload(`/students/${id}/documents`, 'file', file, { title }); }
              }} />
            </label>
          )}
        </div>
        {s.documents.length === 0 ? <p className="text-sm text-slate-500">No documents uploaded.</p> : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {s.documents.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <FileText size={16} className="text-slate-400" />
                <a href={d.file_url} target="_blank" rel="noreferrer" className="flex-1 text-brand-700 hover:underline">{d.title}</a>
                {canEdit && <button onClick={() => delDoc(d.id)} className="text-red-500 hover:text-red-700" aria-label="Delete"><Trash2 size={15} /></button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function Students() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [filters, setFilters] = useState({ search: '', class_id: '', section_id: '', status: '' });
  const [sort, setSort] = useState({ sort_by: 'name', order: 'asc' });
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null); // {type:'form'|'view'|'creds', ...}

  const search = useDebounced(filters.search);
  const { rows, meta, loading, error, reload } = useList('/students', { ...filters, search, ...sort, page, limit: 10 });

  useEffect(() => { api.get('/classes').then((r) => setClasses(r.data.data)); }, [modal]);

  const setFilter = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value, ...(k === 'class_id' ? { section_id: '' } : {}) })); setPage(1); };
  const onSort = (key) => setSort((s) => ({ sort_by: key, order: s.sort_by === key && s.order === 'asc' ? 'desc' : 'asc' }));
  const sections = classes.find((c) => String(c.id) === String(filters.class_id))?.sections || [];

  const deactivate = async (s) => {
    if (!window.confirm(`Deactivate ${s.user.name}? They will no longer be able to log in. Records are kept.`)) return;
    try { await api.delete(`/students/${s.id}`); toast.success('Student deactivated'); reload(); } catch (e) { toast.error(errMsg(e)); }
  };

  const columns = [
    { key: 'name', label: 'Student', sortable: true, render: (s) => (
      <div className="flex items-center gap-3"><Avatar user={s.user} /><div><div className="font-medium">{s.user.name}</div><div className="text-xs text-slate-500">{s.user.email}</div></div></div>) },
    { key: 'admission_no', label: 'Admission No', sortable: true },
    { key: 'class', label: 'Class', render: (s) => `${s.class.name} - ${s.section.name}` },
    { key: 'roll_no', label: 'Roll', sortable: true, render: (s) => s.roll_no ?? '—' },
    { key: 'gender', label: 'Gender', render: (s) => s.gender || '—' },
    { key: 'status', label: 'Status', render: (s) => <span className={`badge ${STATUS_STYLE[s.status]}`}>{s.status}</span> },
    { key: 'actions', label: '', className: 'text-right', render: (s) => (
      <div className="flex justify-end gap-1">
        <button className="btn-outline btn-sm" onClick={() => setModal({ type: 'view', id: s.id })} title="View"><Eye size={14} /></button>
        {isAdmin && <button className="btn-outline btn-sm" onClick={() => setModal({ type: 'form', student: s })} title="Edit"><Pencil size={14} /></button>}
        {isAdmin && s.status === 'ACTIVE' && <button className="btn-outline btn-sm text-red-600" onClick={() => deactivate(s)} title="Deactivate"><Trash2 size={14} /></button>}
      </div>) },
  ];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">Students</h1>
        {isAdmin && <button className="btn-primary" onClick={() => setModal({ type: 'form' })}><Plus size={16} /> New admission</button>}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Search name, email, admission no…" value={filters.search} onChange={setFilter('search')} />
        </div>
        <select className="input" value={filters.class_id} onChange={setFilter('class_id')}><option value="">All classes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="input" value={filters.section_id} onChange={setFilter('section_id')} disabled={!filters.class_id}><option value="">All sections</option>{sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select className="input" value={filters.status} onChange={setFilter('status')}><option value="">Any status</option>{Object.keys(STATUS_STYLE).map((s) => <option key={s}>{s}</option>)}</select>
      </div>

      <DataTable columns={columns} rows={rows} loading={loading} error={error} sort={sort} onSort={onSort} meta={meta} onPage={setPage} emptyText="No students match your filters." />

      <Modal open={modal?.type === 'form'} title={modal?.student ? 'Edit student' : 'New admission'} onClose={() => setModal(null)} wide>
        {modal?.type === 'form' && <StudentForm student={modal.student} classes={classes} onClose={() => setModal(null)}
          onSaved={(creds) => { reload(); setModal(creds ? { type: 'creds', creds } : null); }} />}
      </Modal>
      <Modal open={modal?.type === 'creds'} title="Login credentials" onClose={() => setModal(null)}>
        {modal?.type === 'creds' && <Credentials creds={modal.creds} onClose={() => setModal(null)} />}
      </Modal>
      <Modal open={modal?.type === 'view'} title="Student profile" onClose={() => setModal(null)} wide>
        {modal?.type === 'view' && <StudentDetail id={modal.id} canEdit={isAdmin} onChanged={reload} />}
      </Modal>
    </div>
  );
}
