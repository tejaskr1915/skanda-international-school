import apiClient from '../apiClient';
import { saveToken } from '../tokenManager';

export const admissionApi = {
  async getMe() {
    return apiClient.get('/applications/me');
  },

  async statusLookup(applicationNo: string, mobile?: string) {
    return apiClient.post('/applications/status-lookup', { applicationNo, mobile }, { skipAuth: true });
  },

  async trackApplication(applicationNo: string, mobile?: string) {
    return admissionApi.statusLookup(applicationNo, mobile);
  },

  async sendAdmissionVerifyOtp(payload: {
    mobileNumber: string;
    branchId?: string;
    academicYear?: string;
    fullName?: string;
    email?: string;
  }) {
    return apiClient.post('/admissions/verify/send-otp', payload, { skipAuth: true });
  },

  async sendAdmissionOtp(payload: {
    mobileNumber: string;
    branchId?: string;
    academicYear?: string;
    fullName?: string;
    email?: string;
  }) {
    return admissionApi.sendAdmissionVerifyOtp(payload);
  },

  async confirmAdmissionVerifyOtp(payload: {
    mobileNumber: string;
    phone?: string;
    otp: string;
    code?: string;
    branchId?: string;
    academicYear?: string;
    fullName?: string;
    email?: string;
    password?: string;
    forceNew?: boolean;
  }) {
    const data = await apiClient.post('/admissions/verify/confirm-otp', payload, { skipAuth: true });
    if (data?.token) {
      await saveToken(data.token);
    }
    return data;
  },

  async confirmAdmissionOtp(payload: Parameters<typeof admissionApi.confirmAdmissionVerifyOtp>[0]) {
    return admissionApi.confirmAdmissionVerifyOtp(payload);
  },

  async saveStep(stepNumber: number, payload: any) {
    return apiClient.put(`/applications/step/${stepNumber}`, payload);
  },

  async saveAdmissionStep(applicationId: string, payload: any) {
    return apiClient.put(`/admissions/${applicationId}/save-step`, payload);
  },

  async uploadAdmissionDocument(formData: FormData) {
    return apiClient.post('/applications/upload', formData);
  },

  async submitApplication() {
    return apiClient.post('/applications/submit');
  },

  async submitAdmission() {
    return admissionApi.submitApplication();
  }
};

export default admissionApi;
