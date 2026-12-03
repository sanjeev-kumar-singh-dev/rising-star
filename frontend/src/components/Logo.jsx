export default function Logo({ size = 36, light = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="23" fill="#1d4ed8" />
        <path d="M24 7l4.9 10.2 11.1 1.6-8 7.9 1.9 11.1L24 32.6 14.1 37.8 16 26.7l-8-7.9 11.1-1.6z" fill="#f5b301" />
      </svg>
      <div className="leading-tight">
        <div className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-brand-800'}`}>Rising Star</div>
        <div className={`text-[10px] font-medium uppercase tracking-widest ${light ? 'text-gold-400' : 'text-gold-600'}`}>School</div>
      </div>
    </div>
  );
}
