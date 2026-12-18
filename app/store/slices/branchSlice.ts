import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Platform } from 'react-native';
import api, { getActiveBranchId, setActiveBranchId as persistBranchId } from '../../services/api';

export const CREATE_BRANCH_DRAFT_STORAGE_KEY = 'skanda_create_branch_draft_v1';
const SUPER_ADMIN_BRANCH_KEY = 'skanda_super_admin_branch_id';

function readInitialSuperAdminBranch(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      return (
        window.sessionStorage?.getItem(SUPER_ADMIN_BRANCH_KEY) ||
        window.localStorage?.getItem(SUPER_ADMIN_BRANCH_KEY) ||
        'ALL'
      );
    } catch {}
  }
  return 'ALL';
}

function readInitialCreateDraft(): Record<string, any> | null {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(CREATE_BRANCH_DRAFT_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {}
  }
  return null;
}

export interface BranchState {
  branches: any[];
  activeSuperAdminBranchId: string;
  activeBranchId: string | null;
  selectedBranchDetail: any | null;
  branchConfig: any | null;
  branchAdmins: any[];
  createBranchDraft: Record<string, any> | null;
  editBranchModalState: {
    visible: boolean;
    branch: any | null;
    activeTab: 'IDENTITY' | 'ACADEMICS' | 'OPERATIONS';
  };
  loading: boolean;
  error: string | null;
}

const initialState: BranchState = {
  branches: [],
  activeSuperAdminBranchId: readInitialSuperAdminBranch(),
  activeBranchId: null,
  selectedBranchDetail: null,
  branchConfig: null,
  branchAdmins: [],
  createBranchDraft: readInitialCreateDraft(),
  editBranchModalState: {
    visible: false,
    branch: null,
    activeTab: 'IDENTITY'
  },
  loading: false,
  error: null
};

export const hydrateBranchState = createAsyncThunk('branch/hydrateBranchState', async () => {
  const storedActive = await getActiveBranchId();
  return {
    activeBranchId: storedActive || null,
    activeSuperAdminBranchId: readInitialSuperAdminBranch(),
    createBranchDraft: readInitialCreateDraft()
  };
});

export const fetchBranches = createAsyncThunk(
  'branch/fetchBranches',
  async (branchId: string | undefined, { rejectWithValue }) => {
    try {
      const res = await api.getBranches(branchId);
      return res?.branches || [];
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load branches.');
    }
  }
);

export const fetchBranchDetail = createAsyncThunk(
  'branch/fetchBranchDetail',
  async (branchId: string, { rejectWithValue }) => {
    try {
      const [detailRes, cfgRes] = await Promise.all([
        api.getBranchById(branchId).catch(() => null),
        api.getBranchConfig(branchId).catch(() => null)
      ]);
      return {
        detail: detailRes?.branch || null,
        config: cfgRes?.config || null
      };
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load branch details.');
    }
  }
);

export const createBranch = createAsyncThunk(
  'branch/createBranch',
  async (payload: any, { rejectWithValue }) => {
    try {
      const res = await api.createBranch(payload);
      if (!res?.success || !res?.branch) {
        return rejectWithValue(res?.message || 'Failed to create branch.');
      }
      return res.branch;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to create branch.');
    }
  }
);

export const updateBranch = createAsyncThunk(
  'branch/updateBranch',
  async ({ id, payload }: { id: string; payload: any }, { rejectWithValue }) => {
    try {
      const res = await api.updateBranch(id, payload);
      if (!res?.success || !res?.branch) {
        return rejectWithValue(res?.message || 'Failed to update branch.');
      }
      return res.branch;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to update branch.');
    }
  }
);

export const saveBranchAdmin = createAsyncThunk(
  'branch/saveBranchAdmin',
  async (
    { branchId, adminId, payload }: { branchId: string; adminId?: string; payload: any },
    { rejectWithValue }
  ) => {
    try {
      const res = adminId
        ? await api.updateBranchAdmin(branchId, adminId, payload)
        : await api.provisionStaffUser({ ...payload, branchId });
      if (!res?.success) {
        return rejectWithValue(res?.message || 'Failed to save branch admin.');
      }
      return res.user || res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to save branch admin.');
    }
  }
);

const branchSlice = createSlice({
  name: 'branch',
  initialState,
  reducers: {
    setSuperAdminBranchScope(state, action: PayloadAction<string>) {
      const next = action.payload && action.payload.trim() ? action.payload.trim() : 'ALL';
      state.activeSuperAdminBranchId = next;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        try {
          window.sessionStorage?.setItem(SUPER_ADMIN_BRANCH_KEY, next);
          window.localStorage?.setItem(SUPER_ADMIN_BRANCH_KEY, next);
        } catch {}
      }
      if (next === 'ALL') {
        state.activeBranchId = null;
        void persistBranchId(null);
      } else {
        state.activeBranchId = next;
        void persistBranchId(next);
      }
    },
    setActiveBranchWorkspace(state, action: PayloadAction<string | null>) {
      state.activeBranchId = action.payload;
      void persistBranchId(action.payload);
    },
    updateCreateBranchDraft(state, action: PayloadAction<Record<string, any>>) {
      const sanitized = { ...(action.payload || {}) };
      delete sanitized.adminPassword;
      delete sanitized.adminConfirmPassword;
      state.createBranchDraft = sanitized;
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
        try {
          window.sessionStorage.setItem(CREATE_BRANCH_DRAFT_STORAGE_KEY, JSON.stringify(sanitized));
        } catch {}
      }
    },
    clearCreateBranchDraft(state) {
      state.createBranchDraft = null;
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
        try {
          window.sessionStorage.removeItem(CREATE_BRANCH_DRAFT_STORAGE_KEY);
        } catch {}
      }
    },
    openEditBranchModal(
      state,
      action: PayloadAction<{ branch: any; activeTab?: 'IDENTITY' | 'ACADEMICS' | 'OPERATIONS' }>
    ) {
      state.editBranchModalState = {
        visible: true,
        branch: action.payload.branch,
        activeTab: action.payload.activeTab || 'IDENTITY'
      };
    },
    setEditBranchTab(state, action: PayloadAction<'IDENTITY' | 'ACADEMICS' | 'OPERATIONS'>) {
      state.editBranchModalState.activeTab = action.payload;
    },
    closeEditBranchModal(state) {
      state.editBranchModalState = {
        visible: false,
        branch: null,
        activeTab: 'IDENTITY'
      };
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateBranchState.fulfilled, (state, action) => {
        if (action.payload.activeBranchId) {
          state.activeBranchId = action.payload.activeBranchId;
        }
        state.activeSuperAdminBranchId = action.payload.activeSuperAdminBranchId;
        state.createBranchDraft = action.payload.createBranchDraft;
      })
      .addCase(fetchBranches.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchBranches.fulfilled, (state, action) => {
        state.loading = false;
        state.branches = action.payload;
      })
      .addCase(fetchBranches.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || 'Failed to load branches.';
      })
      .addCase(fetchBranchDetail.fulfilled, (state, action) => {
        if (action.payload.detail) state.selectedBranchDetail = action.payload.detail;
        if (action.payload.config) state.branchConfig = action.payload.config;
      })
      .addCase(createBranch.fulfilled, (state, action) => {
        const idx = state.branches.findIndex((b) => b.id === action.payload.id);
        if (idx === -1) state.branches.push(action.payload);
        else state.branches[idx] = { ...state.branches[idx], ...action.payload };
      })
      .addCase(updateBranch.fulfilled, (state, action) => {
        const idx = state.branches.findIndex((b) => b.id === action.payload.id);
        if (idx === -1) state.branches.push(action.payload);
        else state.branches[idx] = { ...state.branches[idx], ...action.payload };
        if (state.selectedBranchDetail?.id === action.payload.id) {
          state.selectedBranchDetail = { ...state.selectedBranchDetail, ...action.payload };
        }
      });
  }
});

export const {
  setSuperAdminBranchScope,
  setActiveBranchWorkspace,
  updateCreateBranchDraft,
  clearCreateBranchDraft,
  openEditBranchModal,
  setEditBranchTab,
  closeEditBranchModal
} = branchSlice.actions;

export default branchSlice.reducer;
