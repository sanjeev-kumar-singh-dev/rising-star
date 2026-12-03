export default function Loader({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-700" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export const Empty = ({ text = 'Nothing to show yet.' }) => (
  <div className="py-14 text-center text-sm text-slate-500">{text}</div>
);
