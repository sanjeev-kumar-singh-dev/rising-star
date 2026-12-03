import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { GraduationCap, Layers, School, Users } from 'lucide-react';
import api, { errMsg } from '../api/client';
import Loader from '../components/Loader.jsx';
import Avatar from '../components/Avatar.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const PIE = ['#1d4ed8', '#f5b301', '#94a3b8'];

const Stat = ({ icon: Icon, label, value, tone }) => (
  <div className="card flex items-center gap-4 p-5">
    <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${tone}`}><Icon size={24} /></div>
    <div><div className="text-2xl font-bold text-slate-800">{value}</div><div className="text-sm text-slate-500">{label}</div></div>
  </div>
);

const Section = ({ title, children }) => (
  <div className="card p-5"><h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h3>{children}</div>
);

function AdminView({ d }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={GraduationCap} label="Active students" value={d.stats.students} tone="bg-brand-100 text-brand-700" />
        <Stat icon={Users} label="Teachers" value={d.stats.teachers} tone="bg-gold-100 text-gold-600" />
        <Stat icon={School} label="Classes" value={d.stats.classes} tone="bg-emerald-100 text-emerald-700" />
        <Stat icon={Layers} label="Sections" value={d.stats.sections} tone="bg-violet-100 text-violet-700" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="Students per class">
            <div className="h-72">
              <ResponsiveContainer>
                <BarChart data={d.students_by_class}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="class" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="students" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </div>
        <Section title="Gender split">
          <div className="h-72">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={d.students_by_gender} dataKey="count" nameKey="gender" innerRadius={55} outerRadius={90} label>
                  {d.students_by_gender.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Section>
      </div>
      <div className="mt-4">
        <Section title="Recently admitted">
          {d.recent_students.length === 0 ? <p className="text-sm text-slate-500">No students yet.</p> : (
            <ul className="divide-y divide-slate-100">
              {d.recent_students.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2.5">
                  <Avatar user={s.user} /><div className="flex-1"><div className="text-sm font-medium">{s.user.name}</div><div className="text-xs text-slate-500">{s.admission_no}</div></div>
                  <span className="badge bg-brand-50 text-brand-700">{s.class.name}-{s.section.name}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

const StudentCard = ({ s }) => (
  <div className="card flex items-center gap-4 p-5">
    <Avatar user={s.user} size={56} />
    <div>
      <div className="font-semibold">{s.user.name}</div>
      <div className="text-sm text-slate-500">{s.class.name} – Section {s.section.name} · Roll {s.roll_no ?? '—'}</div>
      <div className="text-xs text-slate-400">Admission No: {s.admission_no}</div>
    </div>
  </div>
);

function TeacherView({ d }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="My classes & subjects">
        {d.teaching.length === 0 ? <p className="text-sm text-slate-500">No subjects assigned yet.</p> : (
          <ul className="divide-y divide-slate-100">{d.teaching.map((t, i) => (
            <li key={i} className="flex justify-between py-2 text-sm"><span>{t.class}</span><span className="badge bg-brand-50 text-brand-700">{t.subject}</span></li>
          ))}</ul>
        )}
      </Section>
      <Section title="I am class teacher of">
        {d.class_teacher_of.length === 0 ? <p className="text-sm text-slate-500">None.</p> : (
          <div className="flex flex-wrap gap-2">{d.class_teacher_of.map((s) => <span key={s.id} className="badge bg-gold-100 text-gold-600">{s.name}</span>)}</div>
        )}
      </Section>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/dashboard').then((r) => setData(r.data.data)).catch((e) => setError(errMsg(e)));
  }, []);

  if (error) return <div className="text-red-600">{error}</div>;
  if (!data) return <Loader />;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-800">Dashboard</h1>
        {data.academic_year && <span className="badge bg-gold-100 text-gold-600">Academic year {data.academic_year}</span>}
      </div>
      {['SUPER_ADMIN', 'ADMIN'].includes(user.role) && <AdminView d={data} />}
      {user.role === 'TEACHER' && <TeacherView d={data} />}
      {user.role === 'STUDENT' && data.student && <StudentCard s={data.student} />}
      {user.role === 'PARENT' && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.children?.length ? data.children.map((c) => <StudentCard key={c.id} s={c} />) : <p className="text-slate-500">No children linked to your account.</p>}
        </div>
      )}
    </div>
  );
}
