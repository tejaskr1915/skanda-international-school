import apiClient from '../apiClient';

export const publicApi = {
  async getPublicBranches() {
    return apiClient.get('/public/branches', { skipAuth: true });
  },

  async getPublicCampuses() {
    return apiClient.get('/public/branches', { skipAuth: true });
  },

  async getPublicBranchConfig(branchId: string) {
    return apiClient.get(`/public/branches/${branchId}/config`, { skipAuth: true });
  },

  async getPublicNews() {
    return apiClient.get('/public/news', { skipAuth: true });
  },

  async getPublicGallery() {
    return apiClient.get('/public/gallery', { skipAuth: true });
  },

  async getPublicAlumni() {
    return apiClient.get('/public/alumni', { skipAuth: true });
  },

  async submitPublicEnquiry(payload: {
    fullName: string;
    mobile: string;
    email?: string;
    branchId?: string;
    message?: string;
  }) {
    return apiClient.post('/public/enquiry', payload, { skipAuth: true });
  },

  async getAcademicMetadata() {
    return apiClient.get('/academic/academic-metadata', { skipAuth: true });
  },

  async getAcademicSubjects(
    classOrCourse: string,
    board?: string,
    department?: string,
    institutionType?: string
  ) {
    return apiClient.get('/academic/academic-subjects', {
      skipAuth: true,
      params: { classOrCourse, board, department, institutionType }
    });
  },

  // Smart Gate Kiosk (Public / Tablet Interface)
  async getKioskBranches() {
    return apiClient.get('/kiosk/branches', { skipAuth: true });
  },

  async getKioskVisitors(branchId?: string) {
    return apiClient.get('/kiosk/visitors', { skipAuth: true, params: { branchId } });
  },

  async requestVisitorOtp(payload: {
    branchId?: string;
    visitorName: string;
    visitorPhone: string;
    purpose: string;
    hostStudentAdmissionNo?: string;
  }) {
    return apiClient.post('/kiosk/visitors/request-otp', payload, { skipAuth: true });
  },

  async verifyVisitorOtp(payload: { visitorLogId: string; otpCode: string }) {
    return apiClient.post('/kiosk/visitors/verify-otp', payload, { skipAuth: true });
  },

  async checkoutVisitor(id: string) {
    return apiClient.post(`/kiosk/visitors/${id}/checkout`, {}, { skipAuth: true });
  },

  async updateKioskVisitor(id: string, payload: any) {
    return apiClient.put(`/kiosk/visitors/${id}`, payload, { skipAuth: true });
  },

  async scanGatePassQr(qrPayload: string) {
    return apiClient.post('/kiosk/scan-qr', { qrPayload }, { skipAuth: true });
  },

  async verifyPincode(params: { pincode: string; state?: string; district?: string; city?: string }) {
    return apiClient.get('/location/verify-pincode', { skipAuth: true, params });
  }
};

export default publicApi;
