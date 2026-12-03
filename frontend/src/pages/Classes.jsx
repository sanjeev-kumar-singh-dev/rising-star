import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Plus, Trash2, Users } from 'lucide-react';
import api, { errMsg } from '../api/client';
import Loader from '../components/Loader.jsx';
import Modal from '../components/Modal.jsx';
import Field from '../components/Field.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

// Small helper: run an API call, toast the result, refresh data
function useAction(reload) {
  const toast = useToast();
  return async (fn, okMsg) => {
    try { const r = await fn(); toast.success(okMsg || r?.data?.message || 'Done'); await reload(); return true; }
    catch (e) { toast.error(errMsg(e)); return false; }
  };
}

function SubjectMapping({ cls, subjects, teachers, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [subjectId, setSubjectId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const load = useCallback(() => api.get(`/classes/${cls.id}`).then((r) => setDetail(r.data.data)), [cls.id]);
  useEffect(() => { load(); }, [load]);
  const act = useAction(async () => { await load(); onChanged(); });

  if (!detail) return <Loader />;
  const free = subjects.filter((s) => !detail.subjects.some((d) => d.subject_id === s.id));

  return (
    <div className="space-y-4">
      {detail.subjects.length === 0 ? <p className="text-sm text-slate-500">No subjects assigned to this class yet.</p> : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {detail.subjects.map((s) => (
            <li key={s.subject_id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="badge bg-brand-50 text-brand-700">{s.code}</span>
              <span className="flex-1 font-medium">{s.name}</span>
              <span className="text-slate-500">{s.teacher || 'No teacher'}</span>
              <button className="text-red-500 hover:text-red-700" aria-label="Remove" onClick={() => act(() => api.delete(`/classes/${cls.id}/subjects/${s.subject_id}`), 'Subject removed')}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-lg bg-slate-50 p-3">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Assign subject &amp; teacher</div>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <select className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Subject…</option>
            {[...free, ...subjects.filter((s) => !free.includes(s))].map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select className="input" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="">Teacher…</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.user.name}</option>)}
          </select>
          <button className="btn-primary" disabled={!subjectId} onClick={async () => {
            if (await act(() => api.post(`/classes/${cls.id}/subjects`, { subject_id: Number(subjectId), teacher_id: teacherId ? Number(teacherId) : null }), 'Subject assigned')) { setSubjectId(''); setTeacherId(''); }
          }}>Assign</button>
        </div>
        <p className="mt-2 text-xs text-slate-400">Choosing a subject that is already assigned just changes its teacher.</p>
      </div>
    </div>
  );
}

export default function Classes() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState('classes');
  const [classes, setClasses] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});

  const reload = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([api.get('/classes'), api.get('/subjects')]);
      setClasses(c.data.data); setSubjects(s.data.data);
    } catch (e) { setError(errMsg(e)); }
  }, []);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { if (isAdmin) api.get('/teachers', { params: { limit: 100 } }).then((r) => setTeachers(r.data.data)).catch(() => {}); }, [isAdmin]);

  const act = useAction(reload);
  const open = (type, init = {}) => { setForm(init); setModal({ type }); };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (error) return <div className="text-red-600">{error}</div>;
  if (!classes) return <Loader />;

  const submit = async (e) => {
    e.preventDefault();
    const calls = {
      class: () => api.post('/classes', { name: form.name?.trim(), level: Number(form.level ?? 0) }),
      section: () => api.post('/sections', { name: form.name?.trim(), class_id: Number(form.class_id), capacity: Number(form.capacity || 40), class_teacher_id: form.teacher_id ? Number(form.teacher_id) : null }),
      subject: () => api.post('/subjects', { name: form.name?.trim(), code: form.code?.trim() }),
    };
    if (await act(calls[modal.type])) setModal(null);
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">Classes &amp; Subjects</h1>
        {isAdmin && (
          <div className="flex gap-2">
            {tab === 'classes' ? (
              <>
                <button className="btn-outline" onClick={() => open('section', { class_id: classes[0]?.id, capacity: 40 })} disabled={!classes.length}><Plus size={16} /> Section</button>
                <button className="btn-primary" onClick={() => open('class', { level: classes.length + 1 })}><Plus size={16} /> Class</button>
              </>
            ) : <button className="btn-primary" onClick={() => open('subject')}><Plus size={16} /> Subject</button>}
          </div>
        )}
      </div>

      <div className="mb-5 flex gap-1 border-b border-slate-200">
        {[['classes', 'Classes & Sections'], ['subjects', 'Subjects']].map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? 'border-gold-500 text-brand-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{label}</button>
        ))}
      </div>

      {tab === 'classes' && (
        classes.length === 0 ? <p className="text-slate-500">No classes yet.</p> : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {classes.map((c) => (
              <div key={c.id} className="card p-5">
                <div className="mb-3 flex items-start justify-between">
                  <div><h3 className="text-lg font-bold text-brand-800">{c.name}</h3><div className="flex items-center gap-1 text-xs text-slate-500"><Users size={12} /> {c.students} students</div></div>
                  <div className="flex gap-1">
                    <button className="btn-outline btn-sm" onClick={() => setModal({ type: 'mapping', cls: c })}><BookOpen size={14} /> Subjects</button>
                    {isAdmin && <button className="btn-outline btn-sm text-red-600" aria-label="Delete class" onClick={() => window.confirm(`Delete ${c.name}?`) && act(() => api.delete(`/classes/${c.id}`), 'Class deleted')}><Trash2 size={14} /></button>}
                  </div>
                </div>
                {c.sections.length === 0 ? <p className="text-sm text-slate-400">No sections.</p> : (
                  <ul className="space-y-2">
                    {c.sections.map((s) => (
                      <li key={s.id} className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-100 font-bold text-gold-600">{s.name}</span>
                        <div className="flex-1"><div className="font-medium">{s.students}/{s.capacity} students</div><div className="text-xs text-slate-500">{s.class_teacher ? `Class teacher: ${s.class_teacher}` : 'No class teacher'}</div></div>
                        {isAdmin && <button className="text-red-500 hover:text-red-700" aria-label="Delete section" onClick={() => window.confirm(`Delete section ${s.name}?`) && act(() => api.delete(`/sections/${s.id}`), 'Section deleted')}><Trash2 size={14} /></button>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'subjects' && (
        <div className="card divide-y divide-slate-100">
          {subjects.length === 0 && <p className="p-6 text-center text-sm text-slate-500">No subjects yet.</p>}
          {subjects.map((s) => (
            <div key={s.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="badge bg-brand-50 text-brand-700">{s.code}</span>
              <span className="flex-1 font-medium">{s.name}</span>
              {isAdmin && <button className="text-red-500 hover:text-red-700" aria-label="Delete subject" onClick={() => window.confirm(`Delete ${s.name}?`) && act(() => api.delete(`/subjects/${s.id}`), 'Subject deleted')}><Trash2 size={15} /></button>}
            </div>
          ))}
        </div>
      )}

      <Modal open={['class', 'section', 'subject'].includes(modal?.type)} title={`New ${modal?.type || ''}`} onClose={() => setModal(null)}>
        <form onSubmit={submit} className="space-y-4">
          {modal?.type === 'section' && (
            <Field label="Class"><select className="input" value={form.class_id ?? ''} onChange={set('class_id')}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          )}
          <Field label={modal?.type === 'section' ? 'Section name (e.g. A)' : 'Name'}><input className="input" required value={form.name || ''} onChange={set('name')} /></Field>
          {modal?.type === 'class' && <Field label="Level (for ordering)"><input className="input" type="number" min="0" max="20" value={form.level ?? 0} onChange={set('level')} /></Field>}
          {modal?.type === 'subject' && <Field label="Code (e.g. MAT)"><input className="input" required maxLength={10} value={form.code || ''} onChange={set('code')} /></Field>}
          {modal?.type === 'section' && (
            <>
              <Field label="Capacity"><input className="input" type="number" min="1" value={form.capacity ?? 40} onChange={set('capacity')} /></Field>
              <Field label="Class teacher"><select className="input" value={form.teacher_id ?? ''} onChange={set('teacher_id')}><option value="">None</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.user.name}</option>)}</select></Field>
            </>
          )}
          <div className="flex justify-end gap-2"><button type="button" className="btn-outline" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary">Create</button></div>
        </form>
      </Modal>

      <Modal open={modal?.type === 'mapping'} title={`${modal?.cls?.name || ''} – subjects & teachers`} onClose={() => setModal(null)} wide>
        {modal?.type === 'mapping' && (isAdmin
          ? <SubjectMapping cls={modal.cls} subjects={subjects} teachers={teachers} onChanged={reload} />
          : <SubjectMapping cls={modal.cls} subjects={[]} teachers={[]} onChanged={reload} />)}
      </Modal>
    </div>
  );
}
