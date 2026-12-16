'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState
} from 'react';

import {
  apiErrorMessage,
  apiFetch,
  clearApiTokens,
  getApiRefreshToken,
  refreshApiSession,
  setApiAccessToken,
  setApiRefreshToken,
  toUserFacingError,
  type ApiUser,
  type ForgotPasswordResponse,
  type RegisterPendingResponse,
  type TokenPairResponse
} from '@/lib/api';
import { getQueryClient } from '@/lib/query-client';

// ============================================================
// Types
// ============================================================

export type UserRole =
  | 'system_admin'
  | 'organization'
  | 'researcher'
  | 'viewer';

/** True for Owner (organization) or Researcher — can mutate surveys/reports. */
export function canEditOrg(role: UserRole | undefined | null): boolean {
  return role === 'organization' || role === 'researcher' || role === 'system_admin';
}

/** True only for org Owner. */
export function isOrgOwner(role: UserRole | undefined | null): boolean {
  return role === 'organization' || role === 'system_admin';
}

/** Stable cache key for tenant-scoped React Query options. */
export function authTenantScope(
  user: Pick<AuthUser, 'id' | 'organizationId'> | null | undefined
): string {
  if (!user) return '';
  return user.organizationId || user.id;
}

function principalCacheKey(
  user: Pick<AuthUser, 'id' | 'organizationId'> | null | undefined
): string | null {
  if (!user) return null;
  return `${user.id}:${user.organizationId ?? ''}`;
}

/** Logged-in org seat (Owner / Researcher / Viewer). Not a respondent. */
export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  organizationId: string | null;
  organizationName: string | null;
  organizationDescription: string | null;
  organizationWebsite: string | null;
  organizationCsoProfile: Record<string, unknown> | null;
  phone: string | null;
  jobTitle: string | null;
  bio: string | null;
  avatarUrl: string | null;
  impersonation: boolean;
  impersonatorId: string | null;
}

interface AuthContextValue {
  isSignedIn: boolean;
  isLoading: boolean;
  /** True while logout request + session clear are in flight. */
  isLoggingOut: boolean;
  /** True when the session is an admin impersonating an org owner. */
  isImpersonating: boolean;
  user: AuthUser | null;
  /** In-memory only — never persisted. Prefer httpOnly cookies for auth. */
  accessToken: string | null;
  login: (email: string, password: string) => Promise<TokenPairResponse>;
  /** Exchange a Google Identity Services ID token for SurvAI session cookies. */
  loginWithGoogle: (credential: string) => Promise<TokenPairResponse>;
  /**
   * Creates an Organization account and emails a verification OTP.
   * Does not sign in — call `verifyEmail` next.
   */
  register: (data: {
    email: string;
    password: string;
    organizationName: string;
    fullName?: string;
  }) => Promise<RegisterPendingResponse>;
  /** Confirm signup OTP and establish the session. */
  verifyEmail: (email: string, code: string) => Promise<void>;
  /** Resend signup OTP for an unverified email. */
  resendVerification: (email: string) => Promise<RegisterPendingResponse>;
  /** Request a password-reset OTP email (anti-enumeration; may include dev_code). */
  requestPasswordReset: (email: string) => Promise<ForgotPasswordResponse>;
  /** Set a new password using email + OTP from the reset email. */
  confirmPasswordReset: (
    email: string,
    code: string,
    newPassword: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  /** Replace local user state after profile updates. */
  setUserFromApi: (apiUser: ApiUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapUser(u: ApiUser): AuthUser {
  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    role: u.role,
    organizationId: u.organization_id,
    organizationName: u.organization_name,
    organizationDescription: u.organization_description ?? null,
    organizationWebsite: u.organization_website ?? null,
    organizationCsoProfile: u.organization_cso_profile ?? null,
    phone: u.phone ?? null,
    jobTitle: u.job_title ?? null,
    bio: u.bio ?? null,
    avatarUrl: u.avatar_url ?? null,
    impersonation: Boolean(u.impersonation),
    impersonatorId: u.impersonator_id ?? null
  };
}

function parseJwtExp(token: string): number | null {
  try {
    const base64Url = token.split('.')[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = JSON.parse(
      decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      )
    ) as { exp?: number };
    return typeof jsonPayload.exp === 'number' ? jsonPayload.exp : null;
  } catch {
    return null;
  }
}

// ============================================================
// Provider
// ============================================================

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const principalKeyRef = useRef<string | null>(null);

  const syncTenantQueryCache = useCallback((nextUser: AuthUser | null) => {
    const nextKey = principalCacheKey(nextUser);
    const prevKey = principalKeyRef.current;
    // Drop cached dashboard/org data whenever the signed-in principal changes
    // (logout, login as someone else, impersonation). Same-user token refresh
    // keeps the same key and must not wipe the cache.
    if (prevKey !== null && prevKey !== nextKey) {
      getQueryClient().clear();
    }
    principalKeyRef.current = nextKey;
  }, []);

  const clearSession = useCallback(() => {
    syncTenantQueryCache(null);
    setAccessToken(null);
    clearApiTokens();
    setUser(null);
  }, [syncTenantQueryCache]);

  const applyTokenPair = useCallback(
    (data: TokenPairResponse) => {
      const next = mapUser(data.user);
      syncTenantQueryCache(next);
      setAccessToken(data.access_token);
      setApiAccessToken(data.access_token);
      setApiRefreshToken(data.refresh_token);
      setUser(next);
    },
    [syncTenantQueryCache]
  );

  const hydrate = useEffectEvent(async () => {
    // Hard ceiling so the sign-in gate can never sit on "Checking session"
    // forever. Aiven refresh can be ~10–15s when warm; keep headroom.
    const hardStop = window.setTimeout(() => {
      setIsLoading(false);
    }, 18_000);

    try {
      const pair = await refreshApiSession(15_000);
      if (pair) {
        applyTokenPair(pair);
        return;
      }

      // Do not fall back to cookie-only /auth/me. That leaves isSignedIn true
      // without an in-memory Bearer token, so cross-origin API calls fail while
      // the shell looks logged in. Require a refreshable token pair.
      clearSession();
    } catch {
      clearSession();
    } finally {
      window.clearTimeout(hardStop);
      setIsLoading(false);
    }
  });

  useEffect(() => {
    void hydrate();
  }, []);

  // Proactive refresh while access token is in memory
  useEffect(() => {
    if (!accessToken) return;
    const exp = parseJwtExp(accessToken);
    if (!exp) return;

    const msUntilExpiry = exp * 1000 - Date.now();
    const delay = Math.max(msUntilExpiry - 60_000, 5_000);

    const timer = setTimeout(async () => {
      try {
        const pair = await refreshApiSession();
        if (pair) {
          applyTokenPair(pair);
          return;
        }
        clearSession();
      } catch {
        clearSession();
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [accessToken, applyTokenPair, clearSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            toUserFacingError(
              new Error(apiErrorMessage(data, 'Incorrect email or password')),
              'Incorrect email or password'
            )
          );
        }
        const pair = data as TokenPairResponse;
        applyTokenPair(pair);
        return pair;
      } catch (err) {
        throw new Error(toUserFacingError(err, 'Could not sign in. Please try again.'), {
          cause: err
        });
      }
    },
    [applyTokenPair]
  );

  const loginWithGoogle = useCallback(
    async (credential: string) => {
      try {
        const res = await apiFetch('/auth/google', {
          method: 'POST',
          body: JSON.stringify({ credential })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            toUserFacingError(
              new Error(apiErrorMessage(data, 'Google sign-in failed')),
              'Google sign-in failed'
            )
          );
        }
        const pair = data as TokenPairResponse;
        applyTokenPair(pair);
        return pair;
      } catch (err) {
        throw new Error(
          toUserFacingError(err, 'Google sign-in failed. Please try again.'),
          { cause: err }
        );
      }
    },
    [applyTokenPair]
  );

  const register = useCallback(
    async (input: {
      email: string;
      password: string;
      organizationName: string;
      fullName?: string;
    }): Promise<RegisterPendingResponse> => {
      try {
        const res = await apiFetch('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email: input.email,
            password: input.password,
            organization_name: input.organizationName,
            full_name: input.fullName ?? input.organizationName
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            toUserFacingError(
              new Error(apiErrorMessage(data, 'Could not create your organization')),
              'Could not create your organization'
            )
          );
        }
        return data as RegisterPendingResponse;
      } catch (err) {
        throw new Error(
          toUserFacingError(err, 'Could not create your organization. Please try again.'),
          { cause: err }
        );
      }
    },
    []
  );

  const verifyEmail = useCallback(
    async (email: string, code: string) => {
      try {
        const res = await apiFetch('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ email, code })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            toUserFacingError(
              new Error(apiErrorMessage(data, 'Invalid or expired verification code')),
              'Invalid or expired verification code'
            )
          );
        }
        applyTokenPair(data as TokenPairResponse);
      } catch (err) {
        throw new Error(
          toUserFacingError(err, 'Could not verify email. Please try again.'),
          { cause: err }
        );
      }
    },
    [applyTokenPair]
  );

  const resendVerification = useCallback(async (email: string) => {
    try {
      const res = await apiFetch('/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          toUserFacingError(
            new Error(apiErrorMessage(data, 'Could not resend verification code')),
            'Could not resend verification code'
          )
        );
      }
      return data as RegisterPendingResponse;
    } catch (err) {
      throw new Error(
        toUserFacingError(err, 'Could not resend verification code. Please try again.'),
        { cause: err }
      );
    }
  }, []);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<ForgotPasswordResponse> => {
      try {
        const res = await apiFetch('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            toUserFacingError(
              new Error(apiErrorMessage(data, 'Could not send reset email')),
              'Could not send reset email'
            )
          );
        }
        return data as ForgotPasswordResponse;
      } catch (err) {
        throw new Error(
          toUserFacingError(err, 'Could not send reset email. Please try again.'),
          { cause: err }
        );
      }
    },
    []
  );

  const confirmPasswordReset = useCallback(
    async (email: string, code: string, newPassword: string) => {
      try {
        const res = await apiFetch('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            email,
            code,
            new_password: newPassword
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            toUserFacingError(
              new Error(apiErrorMessage(data, 'Invalid or expired reset code')),
              'Invalid or expired reset code'
            )
          );
        }
      } catch (err) {
        throw new Error(
          toUserFacingError(err, 'Could not reset password. Please try again.'),
          { cause: err }
        );
      }
    },
    []
  );

  const logout = useCallback(async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      const refresh = getApiRefreshToken();
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify(refresh ? { refresh_token: refresh } : {})
      });
    } catch {
      // ignore network errors — clear local session anyway
    } finally {
      clearSession();
      setIsLoggingOut(false);
    }
  }, [clearSession, isLoggingOut]);

  const setUserFromApi = useCallback(
    (apiUser: ApiUser) => {
      const next = mapUser(apiUser);
      syncTenantQueryCache(next);
      setUser(next);
    },
    [syncTenantQueryCache]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      isSignedIn: !!user,
      isLoading,
      isLoggingOut,
      isImpersonating: Boolean(user?.impersonation),
      user,
      accessToken,
      login,
      loginWithGoogle,
      register,
      verifyEmail,
      resendVerification,
      requestPasswordReset,
      confirmPasswordReset,
      logout,
      setUserFromApi
    }),
    [
      accessToken,
      isLoading,
      isLoggingOut,
      user,
      login,
      loginWithGoogle,
      register,
      verifyEmail,
      resendVerification,
      requestPasswordReset,
      confirmPasswordReset,
      logout,
      setUserFromApi
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

/**
 * @deprecated Use `useAuth` instead.
 */
export const useMockAuth = useAuth;
