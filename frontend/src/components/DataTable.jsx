import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import Loader, { Empty } from './Loader.jsx';

// columns: [{ key, label, sortable?, render?(row), className? }]
export default function DataTable({ columns, rows, loading, error, sort, onSort, meta, onPage, emptyText }) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {columns.map((c) => {
                const active = sort?.sort_by === c.key;
                return (
                  <th key={c.key} className={`whitespace-nowrap px-4 py-3 font-semibold ${c.className || ''}`}>
                    {c.sortable && onSort ? (
                      <button onClick={() => onSort(c.key)} className="inline-flex items-center gap-1 hover:text-brand-700">
                        {c.label}
                        {active && (sort.order === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </button>
                    ) : c.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!loading && !error && rows.map((row) => (
              <tr key={row.id} className="hover:bg-slate-50/70">
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-middle ${c.className || ''}`}>{c.render ? c.render(row) : row[c.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {loading && <Loader />}
      {error && <div className="px-4 py-10 text-center text-sm text-red-600">{error}</div>}
      {!loading && !error && rows.length === 0 && <Empty text={emptyText} />}

      {meta && meta.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
          <span>Page {meta.page} of {meta.total_pages} · {meta.total} total</span>
          <div className="flex gap-2">
            <button className="btn-outline btn-sm" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}><ChevronLeft size={14} /> Prev</button>
            <button className="btn-outline btn-sm" disabled={meta.page >= meta.total_pages} onClick={() => onPage(meta.page + 1)}>Next <ChevronRight size={14} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
