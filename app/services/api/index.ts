import { apiClient } from '../apiClient';
import { getApiBaseUrl, getServerBaseUrl, resolveFileUrl } from '../../config/api';
import {
  clearToken,
  getActiveBranchIdSync,
  getTokenSync,
  saveToken,
  setActiveBranchId as persistActiveBranchId
} from '../tokenManager';
import { authApi } from './authApi';
import { publicApi } from './publicApi';
import { admissionApi } from './admissionApi';
import { superAdminApi } from './superAdminApi';
import { adminApi } from './adminApi';
import { teacherApi } from './teacherApi';
import { studentApi } from './studentApi';
import { systemApi } from './systemApi';
import { gateApi } from './gateApi';
import { catalogueApi } from './catalogueApi';

export * from './authApi';
export * from './publicApi';
export * from './admissionApi';
export * from './superAdminApi';
export * from './adminApi';
export * from './teacherApi';
export * from './studentApi';
export * from './systemApi';
export * from './gateApi';
export * from './catalogueApi';
export * from '../tokenManager';
export * from '../tabSync';
export { apiClient } from '../apiClient';
export { storage } from '../storage';

export const api = {
  getBaseUrl(): string {
    return getApiBaseUrl();
  },
  getServerUrl(): string {
    return getServerBaseUrl();
  },
  resolveFileUrl(filePath?: string | null): string {
    return resolveFileUrl(filePath);
  },
  setToken(token: string | null) {
    if (token) void saveToken(token);
    else void clearToken();
  },
  getToken(): string | null {
    return getTokenSync();
  },
  setPortalToken(token: string | null) {
    if (token) void saveToken(token);
    else void clearToken();
  },
  getPortalToken(): string | null {
    return getTokenSync();
  },
  setActiveBranchId(branchId: string | null) {
    void persistActiveBranchId(branchId);
  },
  getActiveBranchId(): string | null {
    return getActiveBranchIdSync();
  },
  portalRequest(endpoint: string, options?: any) {
    return apiClient.request(endpoint, options);
  },
  ...authApi,
  ...publicApi,
  ...admissionApi,
  ...superAdminApi,
  ...adminApi,
  ...teacherApi,
  ...studentApi,
  ...systemApi,
  ...gateApi,
  ...catalogueApi
};

export default api;
