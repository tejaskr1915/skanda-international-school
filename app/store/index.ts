import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import branchReducer from './slices/branchSlice';
import catalogueReducer from './slices/catalogueSlice';
import superAdminReducer from './slices/superAdminSlice';
import branchAdminReducer from './slices/branchAdminSlice';
import studentParentReducer from './slices/studentParentSlice';
import teacherReducer from './slices/teacherSlice';
import admissionsReducer from './slices/admissionsSlice';
import uiReducer from './slices/uiSlice';
import { registerStoreApiBridge } from './apiBridge';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    branch: branchReducer,
    catalogue: catalogueReducer,
    superAdmin: superAdminReducer,
    branchAdmin: branchAdminReducer,
    studentParent: studentParentReducer,
    teacher: teacherReducer,
    admissions: admissionsReducer,
    ui: uiReducer
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false
    })
});

registerStoreApiBridge(
  () => {
    const auth = store.getState().auth;
    return auth.portalToken || auth.token || null;
  },
  () => {
    const br = store.getState().branch;
    const auth = store.getState().auth;
    if (auth.role === 'SUPER_ADMIN') {
      return br.activeSuperAdminBranchId && br.activeSuperAdminBranchId !== 'ALL'
        ? br.activeSuperAdminBranchId
        : br.activeBranchId || null;
    }
    return br.activeBranchId || auth.portalUser?.branchId || null;
  }
);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
