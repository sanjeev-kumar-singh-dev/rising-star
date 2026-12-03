import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api/client';

// Fetches a (paginated) list. Empty params are dropped so "" never reaches the API.
export default function useList(path, params = {}) {
  const [state, setState] = useState({ rows: [], meta: null, loading: true, error: null });
  const key = JSON.stringify(params);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    const clean = Object.fromEntries(Object.entries(JSON.parse(key)).filter(([, v]) => v !== '' && v != null));
    try {
      const { data } = await api.get(path, { params: clean });
      setState({ rows: data.data, meta: data.meta || null, loading: false, error: null });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errMsg(e) }));
    }
  }, [path, key]);

  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export function useDebounced(value, ms = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
