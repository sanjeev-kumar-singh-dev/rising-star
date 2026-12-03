import axios from 'axios';

// Access token lives in memory only (nothing persisted for XSS to steal).
// The refresh token is an httpOnly cookie managed by the browser.
const api = axios.create({ baseURL: '/api', withCredentials: true });

let accessToken = null;
let onSessionExpired = () => {};

export const setAccessToken = (t) => { accessToken = t; };
export const setSessionExpiredHandler = (fn) => { onSessionExpired = fn; };

api.interceptors.request.use((cfg) => {
  if (accessToken) cfg.headers.Authorization = `Bearer ${accessToken}`;
  return cfg;
});

// Shared promise so parallel 401s trigger only one refresh call
let refreshing = null;
export function refreshSession() {
  if (!refreshing) {
    refreshing = axios
      .post('/api/auth/refresh', null, { withCredentials: true })
      .then((r) => {
        setAccessToken(r.data.data.access_token);
        return r.data.data;
      })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const { config, response } = error;
    if (response?.status === 401 && config && !config._retried && !config.url.startsWith('/auth/')) {
      config._retried = true;
      try {
        await refreshSession();
        return api(config); // retry with the new token
      } catch {
        setAccessToken(null);
        onSessionExpired();
      }
    }
    return Promise.reject(error);
  }
);

// First validation message, else server message, else network error
export const errMsg = (e) =>
  e?.response?.data?.errors?.[0]?.message || e?.response?.data?.message || e?.message || 'Something went wrong';

export default api;
