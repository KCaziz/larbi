import { useEffect, useMemo, useState } from 'react';
import { ApiError, api } from '../lib/api.js';
import { AuthContext } from './auth-context.js';
import { track } from '../lib/analytics.js';
import { loadExtraTexts } from '../i18n/index.js';

// The frontend never decides who the user is: it only mirrors what the server
// says (GET /auth/me, backed by the httpOnly session cookie). Hiding a page
// here is a UX convenience — every real check happens on the API.
// Never blocks a sign-in: if the download fails, the texts come at their first need.
const withExtraTexts = () => loadExtraTexts().catch(() => null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null });

  // Bumped by retry() to re-run the session check.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/auth/me', { signal: controller.signal })
      // 2026-12-12: a signed-in person's screens (the applications, the
      // administration, the professional spaces) use the « extra » texts: they
      // are there before any of those screens is drawn (i18n/index.js).
      .then(async ({ user }) => {
        await withExtraTexts();
        setState({ status: 'authenticated', user });
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setState({
          status: err instanceof ApiError && err.status === 401 ? 'anonymous' : 'error',
          user: null,
        });
      });
    return () => controller.abort();
  }, [attempt]);

  const value = useMemo(
    () => ({
      ...state,
      retry: () => {
        setState({ status: 'loading', user: null });
        setAttempt((n) => n + 1);
      },
      async login(credentials) {
        const { user } = await api.post('/auth/login', credentials);
        await withExtraTexts();
        setState({ status: 'authenticated', user });
        return user;
      },
      async register(data) {
        const { user } = await api.post('/auth/register', data);
        await withExtraTexts();
        setState({ status: 'authenticated', user });
        track('sign_up', { method: 'email' });
        return user;
      },
      async logout() {
        // Only clear local state once the server confirmed: otherwise the UI
        // would claim "logged out" while the cookie is still valid.
        await api.post('/auth/logout');
        setState({ status: 'anonymous', user: null });
      },
      // Profile fields: name, email (+ currentPassword), accountType.
      async updateProfile(fields) {
        try {
          const { user } = await api.patch('/auth/me', fields);
          setState({ status: 'authenticated', user });
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            setState({ status: 'anonymous', user: null });
          }
          throw err;
        }
      },
      async updateAccountType(accountType) {
        const { user } = await api.patch('/auth/me', { accountType });
        setState({ status: 'authenticated', user });
      },
      // Re-reads the session without the loading state (after a payment: the
      // access level changed on the server, P3-09).
      async refresh() {
        const { user } = await api.get('/auth/me');
        setState({ status: 'authenticated', user });
        return user;
      },
      async changePassword(currentPassword, newPassword) {
        await api.post('/auth/password', { currentPassword, newPassword });
      },
    }),
    [state],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
