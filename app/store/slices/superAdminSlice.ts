import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import api from '../../services/api';

export interface SuperAdminState {
  dashboardMetrics: Record<string, any>;
  dashboardEvents: any[];
  staffUsers: any[];
  settings: Record<string, any> | null;
  settingsScopeKey: string;
  auditLogs: any[];
  auditMetrics: Record<string, any>;
  auditFilters: {
    branchId: string;
    institutionType: string;
    fromDate: string;
    toDate: string;
    category: string;
  };
  loadingFlags: {
    dashboard: boolean;
    staffUsers: boolean;
    settings: boolean;
    savingSettings: boolean;
    audit: boolean;
  };
  lastAuditRequestKey: string | null;
  lastAuditFetchedAt: number;
  error: string | null;
}

const initialState: SuperAdminState = {
  dashboardMetrics: {},
  dashboardEvents: [],
  staffUsers: [],
  settings: null,
  settingsScopeKey: 'GLOBAL',
  auditLogs: [],
  auditMetrics: {
    totalStudents: 0,
    schoolStudents: 0,
    collegeStudents: 0,
    feesCollected: 0,
    feeDues: 0,
    applicationsCount: 0,
    enrolledCount: 0,
    attendancePct: 96
  },
  auditFilters: {
    branchId: 'ALL',
    institutionType: 'ALL',
    fromDate: '2026-01-01',
    toDate: '2026-12-31',
    category: 'All'
  },
  loadingFlags: {
    dashboard: false,
    staffUsers: false,
    settings: false,
    savingSettings: false,
    audit: false
  },
  lastAuditRequestKey: null,
  lastAuditFetchedAt: 0,
  error: null
};

export const fetchSuperAdminDashboard = createAsyncThunk(
  'superAdmin/fetchDashboard',
  async (branchId: string | undefined, { rejectWithValue }) => {
    try {
      const res = await api.getAuditAnalytics({
        branchId: branchId || 'ALL',
        institutionType: 'ALL',
        category: 'All'
      });
      return {
        metrics: res?.metrics || {},
        events: res?.events || res?.logs || []
      };
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load dashboard metrics.');
    }
  }
);

export const fetchStaffUsers = createAsyncThunk(
  'superAdmin/fetchStaffUsers',
  async (branchId: string | undefined, { rejectWithValue }) => {
    try {
      const res = await api.getStaffUsers(branchId);
      return res?.users || [];
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load staff users.');
    }
  }
);

export const fetchGlobalSettings = createAsyncThunk(
  'superAdmin/fetchGlobalSettings',
  async (branchId: string | undefined, { rejectWithValue }) => {
    try {
      const res = await api.getGlobalSettings(branchId);
      return {
        settings: res?.settings || null,
        scopeKey: res?.scopeKey || 'GLOBAL'
      };
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load governance settings.');
    }
  }
);

export const saveGlobalSettings = createAsyncThunk(
  'superAdmin/saveGlobalSettings',
  async ({ payload, branchId }: { payload: any; branchId?: string }, { rejectWithValue }) => {
    try {
      const res = await api.saveGlobalSettings(payload, branchId);
      return {
        settings: res?.settings || payload,
        scopeKey: res?.scopeKey || 'GLOBAL',
        message: res?.message || 'Settings saved successfully.'
      };
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to save governance settings.');
    }
  }
);

export const fetchAuditAnalytics = createAsyncThunk(
  'superAdmin/fetchAuditAnalytics',
  async (
    params: {
      branchId?: string;
      institutionType?: string;
      fromDate?: string;
      toDate?: string;
      category?: string;
      force?: boolean;
    },
    { rejectWithValue }
  ) => {
    try {
      const res = await api.getAuditAnalytics({
        branchId: params.branchId || 'ALL',
        institutionType: params.institutionType || 'ALL',
        fromDate: params.fromDate,
        toDate: params.toDate,
        category: params.category || 'All'
      });
      return {
        metrics: res?.metrics || {},
        logs: Array.isArray(res?.logs) ? res.logs : Array.isArray(res?.events) ? res.events : [],
        reqKey: `${params.branchId || 'ALL'}|${params.institutionType || 'ALL'}|${params.fromDate || ''}|${params.toDate || ''}|${params.category || 'All'}`
      };
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load audit analytics.');
    }
  },
  {
    condition: (params, { getState }) => {
      const state = (getState() as { superAdmin: SuperAdminState }).superAdmin;
      if (params.force) return !state.loadingFlags.audit;
      const reqKey = `${params.branchId || 'ALL'}|${params.institutionType || 'ALL'}|${params.fromDate || ''}|${params.toDate || ''}|${params.category || 'All'}`;
      if (state.loadingFlags.audit && state.lastAuditRequestKey === reqKey) return false;
      if (
        state.lastAuditRequestKey === reqKey &&
        Date.now() - state.lastAuditFetchedAt < 2000
      ) {
        return false;
      }
      return true;
    }
  }
);

const superAdminSlice = createSlice({
  name: 'superAdmin',
  initialState,
  reducers: {
    setAuditFilters(state, action: PayloadAction<Partial<SuperAdminState['auditFilters']>>) {
      state.auditFilters = { ...state.auditFilters, ...action.payload };
    },
    clearSuperAdminError(state) {
      state.error = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSuperAdminDashboard.pending, (state) => {
        state.loadingFlags.dashboard = true;
      })
      .addCase(fetchSuperAdminDashboard.fulfilled, (state, action) => {
        state.loadingFlags.dashboard = false;
        state.dashboardMetrics = action.payload.metrics;
        state.dashboardEvents = action.payload.events;
      })
      .addCase(fetchSuperAdminDashboard.rejected, (state, action) => {
        state.loadingFlags.dashboard = false;
        state.error = (action.payload as string) || 'Failed to load dashboard.';
      })
      .addCase(fetchStaffUsers.pending, (state) => {
        state.loadingFlags.staffUsers = true;
        state.error = null;
      })
      .addCase(fetchStaffUsers.fulfilled, (state, action) => {
        state.loadingFlags.staffUsers = false;
        state.staffUsers = action.payload;
        state.error = null;
      })
      .addCase(fetchStaffUsers.rejected, (state, action) => {
        state.loadingFlags.staffUsers = false;
        state.error = (action.payload as string) || 'Failed to load staff users.';
      })
      .addCase(fetchGlobalSettings.pending, (state) => {
        state.loadingFlags.settings = true;
      })
      .addCase(fetchGlobalSettings.fulfilled, (state, action) => {
        state.loadingFlags.settings = false;
        state.settings = action.payload.settings;
        state.settingsScopeKey = action.payload.scopeKey;
      })
      .addCase(fetchGlobalSettings.rejected, (state, action) => {
        state.loadingFlags.settings = false;
        state.error = (action.payload as string) || 'Failed to load settings.';
      })
      .addCase(saveGlobalSettings.pending, (state) => {
        state.loadingFlags.savingSettings = true;
      })
      .addCase(saveGlobalSettings.fulfilled, (state, action) => {
        state.loadingFlags.savingSettings = false;
        state.settings = action.payload.settings;
        state.settingsScopeKey = action.payload.scopeKey;
      })
      .addCase(saveGlobalSettings.rejected, (state, action) => {
        state.loadingFlags.savingSettings = false;
        state.error = (action.payload as string) || 'Failed to save settings.';
      })
      .addCase(fetchAuditAnalytics.pending, (state, action) => {
        state.loadingFlags.audit = true;
        const p = action.meta.arg;
        state.lastAuditRequestKey = `${p.branchId || 'ALL'}|${p.institutionType || 'ALL'}|${p.fromDate || ''}|${p.toDate || ''}|${p.category || 'All'}`;
      })
      .addCase(fetchAuditAnalytics.fulfilled, (state, action) => {
        state.loadingFlags.audit = false;
        state.auditMetrics = action.payload.metrics;
        state.auditLogs = action.payload.logs;
        state.lastAuditRequestKey = action.payload.reqKey;
        state.lastAuditFetchedAt = Date.now();
      })
      .addCase(fetchAuditAnalytics.rejected, (state, action) => {
        state.loadingFlags.audit = false;
        state.error = (action.payload as string) || 'Failed to load audit analytics.';
      });
  }
});

export const { setAuditFilters, clearSuperAdminError } = superAdminSlice.actions;

export default superAdminSlice.reducer;
