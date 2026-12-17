import apiClient from '../apiClient';
import { clearToken, saveToken, setActiveBranchId } from '../tokenManager';

export const authApi = {
  async registerStep1(payload: { fullName: string; mobile: string; email: string; password: string }) {
    const data = await apiClient.post('/auth/register-step1', payload, { skipAuth: true });
    if (data?.token) await saveToken(data.token);
    return data;
  },

  async sendOtp(mobile: string) {
    return apiClient.post('/auth/send-otp', { mobile }, { skipAuth: true });
  },

  async verifyOtp(mobile: string, otp: string) {
    const data = await apiClient.post('/auth/verify-otp', { mobile, otp }, { skipAuth: true });
    if (data?.token) await saveToken(data.token);
    return data;
  },

  async loginPassword(mobile: string, password: string) {
    const data = await apiClient.post('/auth/login-password', { mobile, password }, { skipAuth: true });
    if (data?.token) await saveToken(data.token);
    return data;
  },

  async loginUser(email: string, password: string, roleTab?: string) {
    const data = await apiClient.post(
      '/portal-auth/login',
      { email, identifier: email, password, roleTab },
      { skipAuth: true }
    );
    if (data?.token) await saveToken(data.token);
    if (data?.user?.branchId) await setActiveBranchId(data.user.branchId);
    return data;
  },

  async portalLogin(email: string, password: string, roleTab?: string) {
    return authApi.loginUser(email, password, roleTab);
  },

  async verifyLoginOtp(identifier: string, otp: string, newPassword: string) {
    const data = await apiClient.post(
      '/portal-auth/verify-otp-reset',
      { identifier, otp, newPassword },
      { skipAuth: true }
    );
    if (data?.token) await saveToken(data.token);
    return data;
  },

  async forgotPortalPassword(identifier: string) {
    return apiClient.post('/portal-auth/forgot-password', { identifier }, { skipAuth: true });
  },

  async verifyOtpResetPassword(identifier: string, otp: string, newPassword: string) {
    return authApi.verifyLoginOtp(identifier, otp, newPassword);
  },

  async firstLoginResetPassword(newPassword: string, temporaryPassword?: string) {
    return apiClient.post('/portal-auth/first-login-reset', {
      newPassword,
      ...(temporaryPassword ? { temporaryPassword } : {})
    });
  },

  async keepCurrentPassword() {
    return apiClient.post('/portal-auth/keep-current-password');
  },

  async getCurrentUser() {
    return apiClient.get('/portal-auth/me');
  },

  async getPortalMe() {
    return authApi.getCurrentUser();
  },

  async logoutUser() {
    await clearToken();
  }
};

export default authApi;
