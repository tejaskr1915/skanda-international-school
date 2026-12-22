import apiClient from '../apiClient';
import { clearToken, getSetupToken, setSetupToken } from '../tokenManager';

function setupHeaders(setupToken?: string): Record<string, string> | undefined {
  return setupToken ? { 'x-setup-token': setupToken } : undefined;
}

export const systemApi = {
  async getBootstrapStatus() {
    return apiClient.get('/system/bootstrap-status', { skipAuth: true });
  },

  async verifySetupKey(username: string, password: string) {
    const data = await apiClient.post('/system/verify-setup-key', { username, password }, { skipAuth: true });
    if (data?.verified === true && data?.setupToken) {
      await setSetupToken(data.setupToken);
    }
    return data;
  },

  async verifySession(setupToken?: string) {
    const token = setupToken || (await getSetupToken()) || '';
    return apiClient.get('/system/verify-session', {
      skipAuth: true,
      headers: setupHeaders(token)
    });
  },

  async getSystemSuperAdmin(setupToken?: string) {
    const token = setupToken || (await getSetupToken()) || '';
    return apiClient.get('/system/super-admin', {
      skipAuth: true,
      headers: setupHeaders(token)
    });
  },

  async createSuperAdmin(
    setupToken: string,
    payload: { fullName: string; email: string; phone: string; password: string }
  ) {
    const token = setupToken || (await getSetupToken()) || '';
    return apiClient.post('/system/create-super-admin', payload, {
      skipAuth: true,
      headers: setupHeaders(token)
    });
  },

  async updateSuperAdmin(
    setupToken: string,
    payload: { fullName: string; email: string; phone: string; password?: string }
  ) {
    const token = setupToken || (await getSetupToken()) || '';
    return apiClient.put('/system/super-admin', payload, {
      skipAuth: true,
      headers: setupHeaders(token)
    });
  },

  async getSeedableTables(setupToken?: string) {
    if (setupToken) {
      return apiClient.get('/system/seedable-tables', {
        skipAuth: true,
        headers: setupHeaders(setupToken)
      });
    }
    return apiClient.get('/system/seedable-tables');
  },

  async seedDummyData(selections: Array<{ tableKey: string; count: number }>, setupToken?: string) {
    if (setupToken) {
      return apiClient.post(
        '/system/seed-dummy-data',
        { selections },
        { skipAuth: true, headers: setupHeaders(setupToken) }
      );
    }
    return apiClient.post('/system/seed-dummy-data', { selections });
  },

  async resetDatabase(
    setupToken?: string,
    credentials?: { username: string; password: string }
  ) {
    const body = credentials ? { username: credentials.username, password: credentials.password } : undefined;
    const res = setupToken
      ? await apiClient.post('/system/reset-database', body, {
          skipAuth: true,
          headers: setupHeaders(setupToken)
        })
      : await apiClient.post('/system/reset-database', body);
    await setSetupToken(null);
    await clearToken();
    return res;
  }
};

export default systemApi;
