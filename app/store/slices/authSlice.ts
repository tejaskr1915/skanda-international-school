import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Platform } from 'react-native';
import api, {
  clearToken,
  getToken,
  saveToken,
  setActiveBranchId as persistBranchId
} from '../../services/api';
import type { ApplicantUser, ApplicationData, PortalUser } from '../../context/AuthContext';

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function' ? atob(base64) : '';
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

function getInitialRoute(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.pathname || '/'}${window.location.search || ''}`;
  }
  return '/';
}

export interface AuthState {
  user: ApplicantUser | null;
  application: ApplicationData | null;
  portalUser: PortalUser | null;
  token: string | null;
  portalToken: string | null;
  role: string | null;
  isAuthenticated: boolean;
  isAuthHydrating: boolean;
  hasSuperAdmin: boolean | null;
  mustChangePassword: boolean;
  passwordPromptSkippedForSession: boolean;
  loginError: string | null;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  currentRoute: string;
  language: string;
}

const initialState: AuthState = {
  user: null,
  application: null,
  portalUser: null,
  token: null,
  portalToken: api.getPortalToken(),
  role: null,
  isAuthenticated: false,
  isAuthHydrating: true,
  hasSuperAdmin: null,
  mustChangePassword: false,
  passwordPromptSkippedForSession: false,
  loginError: null,
  status: 'idle',
  currentRoute: getInitialRoute(),
  language: 'English'
};

export const hydrateAuthSession = createAsyncThunk('auth/hydrateAuthSession', async () => {
  const existingToken = await getToken();
  if (!existingToken) {
    return { kind: 'none' as const };
  }
  const decoded = decodeJwtPayload(existingToken);
  if (decoded?.portalUserId) {
    const pRes = await api.getPortalMe();
    if (pRes?.success && pRes?.user) {
      if (pRes.user.branchId) {
        await persistBranchId(pRes.user.branchId);
      }
      const uid = pRes.user.id;
      const skipped =
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        window.sessionStorage?.getItem(`skanda_skip_pwd_change_${uid}`) === 'true';
      return {
        kind: 'portal' as const,
        token: existingToken,
        user: pRes.user as PortalUser,
        mustChangePassword: Boolean(pRes.user.mustChangePassword) && !skipped,
        skipped: Boolean(skipped)
      };
    }
  } else {
    const res = await api.getMe();
    if (res?.success && res?.application) {
      return {
        kind: 'applicant' as const,
        token: existingToken,
        applicantUser: (res.application.applicantUser || null) as ApplicantUser | null,
        application: res.application as ApplicationData
      };
    }
  }
  await clearToken();
  return { kind: 'none' as const };
});

export const loginUser = createAsyncThunk(
  'auth/loginUser',
  async (
    { email, password, roleTab }: { email: string; password: string; roleTab?: string },
    { rejectWithValue }
  ) => {
    try {
      const res = await api.portalLogin(email, password, roleTab);
      await saveToken(res.token);
      if (res.user?.branchId) {
        await persistBranchId(res.user.branchId);
      }
      const skippedInSession =
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        window.sessionStorage?.getItem(`skanda_skip_pwd_change_${res.user.id}`) === 'true';
      return {
        token: res.token as string,
        user: res.user as PortalUser,
        mustChangePassword: Boolean(res.mustChangePassword || res.user?.mustChangePassword) && !skippedInSession,
        skippedInSession: Boolean(skippedInSession)
      };
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Login failed.');
    }
  }
);

export const updateFirstLoginPassword = createAsyncThunk(
  'auth/updateFirstLoginPassword',
  async (
    { currentPassword, newPassword }: { currentPassword?: string; newPassword: string },
    { rejectWithValue }
  ) => {
    try {
      const res = await api.changeFirstLoginPassword(currentPassword || '', newPassword);
      return res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to update password.');
    }
  }
);

export const keepCurrentPassword = createAsyncThunk(
  'auth/keepCurrentPassword',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.keepCurrentPassword();
      return res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to confirm current password.');
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCurrentRoute(state, action: PayloadAction<string>) {
      state.currentRoute = action.payload;
    },
    setHasSuperAdmin(state, action: PayloadAction<boolean>) {
      state.hasSuperAdmin = action.payload;
    },
    setLanguageState(state, action: PayloadAction<string>) {
      state.language = action.payload;
    },
    setAuthSessionState(
      state,
      action: PayloadAction<{ token: string; user: ApplicantUser; application: ApplicationData }>
    ) {
      state.token = action.payload.token;
      state.user = action.payload.user;
      state.application = action.payload.application;
      state.isAuthenticated = true;
      state.role = 'APPLICANT';
    },
    updateApplicationState(state, action: PayloadAction<ApplicationData>) {
      state.application = action.payload;
    },
    skipPasswordForSession(state, action: PayloadAction<string | undefined>) {
      const uid = action.payload || state.portalUser?.id;
      state.passwordPromptSkippedForSession = true;
      state.mustChangePassword = false;
      if (uid && Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
        try {
          window.sessionStorage.setItem(`skanda_skip_pwd_change_${uid}`, 'true');
        } catch {}
      }
    },
    markPasswordResolved(state, action: PayloadAction<Partial<PortalUser> | undefined>) {
      state.passwordPromptSkippedForSession = true;
      state.mustChangePassword = false;
      if (state.portalUser) {
        state.portalUser = {
          ...state.portalUser,
          ...(action.payload || {}),
          mustChangePassword: false
        } as any;
      }
    },
    clearAuthError(state) {
      state.loginError = null;
    },
    logoutUser(state) {
      const uid = state.portalUser?.id;
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
        try {
          if (uid) window.sessionStorage.removeItem(`skanda_skip_pwd_change_${uid}`);
          window.sessionStorage.removeItem('skanda_super_admin_branch_id');
          window.localStorage?.removeItem('skanda_super_admin_branch_id');
        } catch {}
      }
      void clearToken();
      void persistBranchId(null);
      state.user = null;
      state.application = null;
      state.portalUser = null;
      state.token = null;
      state.portalToken = null;
      state.role = null;
      state.isAuthenticated = false;
      state.mustChangePassword = false;
      state.passwordPromptSkippedForSession = false;
      state.loginError = null;
      state.status = 'idle';
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateAuthSession.pending, (state) => {
        state.isAuthHydrating = true;
      })
      .addCase(hydrateAuthSession.fulfilled, (state, action) => {
        state.isAuthHydrating = false;
        if (action.payload.kind === 'portal') {
          state.portalToken = action.payload.token;
          state.portalUser = action.payload.user;
          state.role = action.payload.user.role;
          state.isAuthenticated = true;
          state.mustChangePassword = action.payload.mustChangePassword;
          state.passwordPromptSkippedForSession = action.payload.skipped;
        } else if (action.payload.kind === 'applicant') {
          state.token = action.payload.token;
          state.user = action.payload.applicantUser;
          state.application = action.payload.application;
          state.role = 'APPLICANT';
          state.isAuthenticated = true;
        }
      })
      .addCase(hydrateAuthSession.rejected, (state) => {
        state.isAuthHydrating = false;
        state.user = null;
        state.portalUser = null;
        state.token = null;
        state.portalToken = null;
        state.application = null;
        state.isAuthenticated = false;
        void clearToken();
      })
      .addCase(loginUser.pending, (state) => {
        state.status = 'loading';
        state.loginError = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.portalToken = action.payload.token;
        state.portalUser = action.payload.user;
        state.role = action.payload.user.role;
        state.isAuthenticated = true;
        state.mustChangePassword = action.payload.mustChangePassword;
        state.passwordPromptSkippedForSession = action.payload.skippedInSession;
        state.loginError = null;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.status = 'failed';
        state.loginError = (action.payload as string) || 'Login failed.';
      })
      .addCase(updateFirstLoginPassword.fulfilled, (state) => {
        state.mustChangePassword = false;
        state.passwordPromptSkippedForSession = true;
        if (state.portalUser) {
          (state.portalUser as any).mustChangePassword = false;
        }
      })
      .addCase(keepCurrentPassword.fulfilled, (state) => {
        state.mustChangePassword = false;
        state.passwordPromptSkippedForSession = true;
        if (state.portalUser) {
          (state.portalUser as any).mustChangePassword = false;
        }
      });
  }
});

export const {
  setCurrentRoute,
  setHasSuperAdmin,
  setLanguageState,
  setAuthSessionState,
  updateApplicationState,
  skipPasswordForSession,
  markPasswordResolved,
  clearAuthError,
  logoutUser
} = authSlice.actions;

export default authSlice.reducer;
