import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getAuthClearedEventName, getStoredToken } from '../../../config/http';
import type { AuthClearedDetail, AuthClearedReason } from '../../../config/http';
import { invalidateWorkspaceCache } from '../../workspace/services/workspaceService';
import {
  clearStoredAuthSession,
  fetchCurrentUser,
  getStoredAuthUser,
  login as loginRequest,
  setStoredAuthUser,
  signup as signupRequest,
} from '../services/authService';
import type { AuthUser, LoginInput, SignupInput } from '../types/model';
import { classifySessionFailure, isAccessRestrictedError } from '../utils/sessionFailure';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'unavailable';

type AuthSessionValue = {
  status: AuthStatus;
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  signup: (input: SignupInput) => Promise<AuthUser>;
  logout: () => void;
  sessionNotice: AuthClearedReason | null;
  dismissSessionNotice: () => void;
  retrySession: () => void;
};

const AuthSessionContext = createContext<AuthSessionValue | null>(null);
const SELECTED_PROJECT_STORAGE_KEY = 'qa_tracker_selected_project_id';
const SELECTED_PROJECT_OWNER_STORAGE_KEY = 'qa_tracker_selected_project_owner';

function clearWorkspaceSelection() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SELECTED_PROJECT_STORAGE_KEY);
  window.localStorage.removeItem(SELECTED_PROJECT_OWNER_STORAGE_KEY);
}

export function AuthSessionProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(getStoredAuthUser());
  const [sessionNotice, setSessionNotice] = useState<AuthClearedReason | null>(null);
  const [hydrateAttempt, setHydrateAttempt] = useState(0);
  const statusRef = useRef<AuthStatus>(status);
  statusRef.current = status;

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      if (!getStoredToken()) {
        if (!cancelled) {
          setUser(null);
          setStatus('unauthenticated');
        }
        return;
      }

      try {
        const currentUser = await fetchCurrentUser();
        if (!cancelled) {
          setUser(currentUser);
          setStatus(currentUser ? 'authenticated' : 'unauthenticated');
        }
      } catch (error) {
        const failure = classifySessionFailure(error);

        if (failure === 'unavailable') {
          // API caída o sin red: se conserva la sesión guardada para poder reintentar.
          if (!cancelled) setStatus('unavailable');
          return;
        }

        clearStoredAuthSession();
        invalidateWorkspaceCache();
        clearWorkspaceSelection();
        queryClient.clear();
        if (!cancelled) {
          setUser(null);
          setStatus('unauthenticated');
          if (failure === 'expired' || failure === 'inactive_organization' || failure === 'inactive_membership') {
            setSessionNotice(failure);
          }
        }
      }
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [queryClient, hydrateAttempt]);

  useEffect(() => {
    const handleAuthCleared = (event: Event) => {
      const reason = (event as CustomEvent<AuthClearedDetail | undefined>).detail?.reason;
      if (reason && statusRef.current === 'authenticated') {
        setSessionNotice(current => current ?? reason);
      }
      invalidateWorkspaceCache();
      clearWorkspaceSelection();
      setStoredAuthUser(null);
      setUser(null);
      setStatus('unauthenticated');
      queryClient.clear();
    };

    window.addEventListener(getAuthClearedEventName(), handleAuthCleared);
    return () => window.removeEventListener(getAuthClearedEventName(), handleAuthCleared);
  }, [queryClient]);

  const dismissSessionNotice = useCallback(() => setSessionNotice(null), []);
  const retrySession = useCallback(() => {
    setStatus('loading');
    setHydrateAttempt(attempt => attempt + 1);
  }, []);

  const value = useMemo<AuthSessionValue>(
    () => ({
      status,
      user,
      isAuthenticated: status === 'authenticated' && Boolean(user),
      async login(input: LoginInput) {
        let result;
        try {
          result = await loginRequest(input);
        } catch (error) {
          // Organización o membresía inactiva: la escena de acceso suspendido sustituye al formulario.
          if (isAccessRestrictedError(error)) setSessionNotice(error.reason);
          throw error;
        }
        invalidateWorkspaceCache();
        setUser(result.user);
        setSessionNotice(null);
        setStatus('authenticated');
        queryClient.clear();
        return result.user;
      },
      async signup(input: SignupInput) {
        const result = await signupRequest(input);
        invalidateWorkspaceCache();
        setUser(result.user);
        setSessionNotice(null);
        setStatus('authenticated');
        queryClient.clear();
        return result.user;
      },
      logout() {
        clearStoredAuthSession();
        invalidateWorkspaceCache();
        clearWorkspaceSelection();
        setUser(null);
        setStatus('unauthenticated');
        queryClient.clear();
      },
      sessionNotice,
      dismissSessionNotice,
      retrySession,
    }),
    [queryClient, status, user, sessionNotice, dismissSessionNotice, retrySession],
  );

  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession() {
  const context = useContext(AuthSessionContext);

  if (!context) {
    throw new Error('useAuthSession must be used inside AuthSessionProvider.');
  }

  return context;
}
