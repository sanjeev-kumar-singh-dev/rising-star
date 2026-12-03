import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BookOpen, CalendarDays, ClipboardCheck, GraduationCap, IndianRupee, LayoutDashboard, LogOut, Megaphone, Menu, School, User, Users, X, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import Logo from './Logo.jsx';
import Avatar from './Avatar.jsx';

const ADMIN = ['SUPER_ADMIN', 'ADMIN'];

// roles: who sees the item · soon: module not built yet (shown greyed out)
const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: null, end: true },
  { to: '/students', label: 'Students', icon: GraduationCap, roles: [...ADMIN, 'TEACHER'] },
  { to: '/teachers', label: 'Teachers', icon: Users, roles: [...ADMIN, 'TEACHER'] },
  { to: '/classes', label: 'Classes & Subjects', icon: School, roles: null },
  { to: '/profile', label: 'My Profile', icon: User, roles: null },
  { label: 'Attendance', icon: ClipboardCheck, soon: true },
  { label: 'Timetable', icon: CalendarDays, soon: true },
  { label: 'Exams & Results', icon: FileText, soon: true },
  { label: 'Fees', icon: IndianRupee, soon: true },
  { label: 'Homework', icon: BookOpen, soon: true },
  { label: 'Notices', icon: Megaphone, soon: true },
];

const ROLE_LABEL = { SUPER_ADMIN: 'Principal', ADMIN: 'Office Admin', TEACHER: 'Teacher', STUDENT: 'Student', PARENT: 'Parent' };

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const items = NAV.filter((n) => !n.roles || user.role === 'SUPER_ADMIN' || n.roles.includes(user.role));

  const sidebar = (
    <div className="flex h-full flex-col bg-brand-900 text-brand-100">
      <div className="flex items-center justify-between px-5 py-5"><Logo light /><button className="lg:hidden" onClick={() => setOpen(false)}><X size={20} /></button></div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {items.map((n) =>
          n.soon ? (
            <div key={n.label} className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-brand-300/50">
              <n.icon size={18} /> {n.label}
              <span className="ml-auto rounded bg-brand-800 px-1.5 py-0.5 text-[10px] uppercase text-gold-400">Soon</span>
            </div>
          ) : (
            <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-gold-500 text-brand-900' : 'hover:bg-brand-800'}`}>
              <n.icon size={18} /> {n.label}
            </NavLink>
          )
        )}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64">{sidebar}</aside>
        </div>
      )}

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
        <button className="rounded p-1 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={22} /></button>
        <div className="hidden text-sm text-slate-500 lg:block">Welcome back, <span className="font-semibold text-slate-800">{user.name}</span></div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <div className="text-sm font-semibold leading-tight">{user.name}</div>
            <div className="text-xs text-slate-500">{ROLE_LABEL[user.role]}</div>
          </div>
          <Avatar user={user} />
          <button className="btn-outline btn-sm" onClick={async () => { await logout(); navigate('/login'); }}><LogOut size={14} /> Logout</button>
        </div>
      </header>

      <main className="p-4 sm:p-6"><Outlet /></main>
    </div>
  );
}
