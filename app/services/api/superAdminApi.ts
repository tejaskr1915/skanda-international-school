import apiClient from '../apiClient';

export const superAdminApi = {
  async getBranches() {
    return apiClient.get('/super-admin/branches');
  },

  async getBranchById(id: string) {
    return apiClient.get(`/super-admin/branches/${id}`);
  },

  async checkBranchCode(code: string, excludeId?: string) {
    return apiClient.get('/super-admin/branches/check-code', {
      params: { code, ...(excludeId ? { excludeId } : {}) }
    });
  },

  async createBranch(payload: any) {
    return apiClient.post('/super-admin/branches', payload);
  },

  async createCompleteBranch(payload: any) {
    return apiClient.post('/super-admin/branches/complete', payload);
  },

  async updateBranch(id: string, payload: any) {
    return apiClient.put(`/super-admin/branches/${id}`, payload);
  },

  async deleteBranch(id: string) {
    return apiClient.delete(`/super-admin/branches/${id}`);
  },

  async getGlobalSettings() {
    return apiClient.get('/super-admin/global-settings');
  },

  async saveGlobalSettings(payload: any) {
    return apiClient.put('/super-admin/global-settings', payload);
  },

  async reopenAcademicYear(payload: { branchId?: string; academicYearName?: string; reason: string }) {
    return apiClient.post('/super-admin/reopen-year', payload);
  },

  async getAuditAnalytics(params: {
    branchId?: string;
    institutionType?: string;
    fromDate?: string;
    toDate?: string;
    category?: string;
  }) {
    return apiClient.get('/super-admin/audit-analytics', { params });
  },

  async getAuditLogs(params: {
    branchId?: string;
    institutionType?: string;
    fromDate?: string;
    toDate?: string;
    category?: string;
  } = {}) {
    return superAdminApi.getAuditAnalytics(params);
  },

  async getCrossBranchAnalytics(params: {
    branchId?: string;
    institutionType?: string;
    fromDate?: string;
    toDate?: string;
    category?: string;
  } = {}) {
    return superAdminApi.getAuditAnalytics(params);
  },

  async getBranchConfig(branchId: string) {
    return apiClient.get(`/super-admin/branches/${branchId}/config`);
  },

  async addBranchSyllabus(branchId: string, payload: any) {
    return apiClient.post(`/super-admin/branches/${branchId}/syllabi`, payload);
  },

  async addBranchGrade(branchId: string, payload: any) {
    return apiClient.post(`/super-admin/branches/${branchId}/grades`, payload);
  },

  async addBranchSubject(branchId: string, payload: any) {
    return apiClient.post(`/super-admin/branches/${branchId}/subjects`, payload);
  },

  async addBranchFeeStructure(branchId: string, payload: any) {
    return apiClient.post(`/super-admin/branches/${branchId}/fee-structures`, payload);
  },

  async getStaffUsers(branchId?: string) {
    return apiClient.get('/super-admin/users', { params: { branchId } });
  },

  async getSuperAdminAccounts(branchId?: string) {
    return superAdminApi.getStaffUsers(branchId);
  },

  async provisionStaffUser(payload: any) {
    return apiClient.post('/super-admin/users', payload);
  },

  async updateStaffPermissions(userId: string, payload: any) {
    return apiClient.put(`/super-admin/users/${userId}/permissions`, payload);
  },

  async updateSyllabus(id: string, payload: any) {
    return apiClient.put(`/super-admin/syllabi/${id}`, payload);
  },

  async deleteSyllabus(id: string) {
    return apiClient.delete(`/super-admin/syllabi/${id}`);
  },

  async updateGrade(id: string, payload: any) {
    return apiClient.put(`/super-admin/grades/${id}`, payload);
  },

  async updateSubject(id: string, payload: any) {
    return apiClient.put(`/super-admin/subjects/${id}`, payload);
  },

  async updateFeeStructure(id: string, payload: any) {
    return apiClient.put(`/super-admin/fee-structures/${id}`, payload);
  },

  async updateStaffUser(id: string, payload: any) {
    return apiClient.put(`/super-admin/users/${id}`, payload);
  },

  async deleteGrade(id: string) {
    return apiClient.delete(`/super-admin/grades/${id}`);
  },

  async deleteSubject(id: string) {
    return apiClient.delete(`/super-admin/subjects/${id}`);
  },

  async deleteFeeStructure(id: string) {
    return apiClient.delete(`/super-admin/fee-structures/${id}`);
  },

  async deleteStaffUser(id: string) {
    return apiClient.delete(`/super-admin/users/${id}`);
  }
};

export default superAdminApi;
