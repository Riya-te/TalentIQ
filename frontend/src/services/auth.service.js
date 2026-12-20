import api, { requestTokenRefresh, setAccessToken } from './api';

export const authService = {
  async registerCandidate(payload) {
    const { data } = await api.post('/auth/register/candidate', payload);
    setAccessToken(data?.data?.accessToken || null);
    return data.data;
  },

  async registerRecruiter(payload) {
    const { data } = await api.post('/auth/register/recruiter', payload);
    setAccessToken(data?.data?.accessToken || null);
    return data.data;
  },

  async acceptInvitation(payload) {
    const { data } = await api.post('/auth/accept-invitation', payload);
    setAccessToken(data?.data?.accessToken || null);
    return data.data;
  },

  async login(payload) {
    const { data } = await api.post('/auth/login', payload);
    setAccessToken(data?.data?.accessToken || null);
    return data.data;
  },

  async refresh() {
    return requestTokenRefresh();
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
    }
  },

  async getMe() {
    const { data } = await api.get('/auth/me');
    return data.data;
  },

  async updateProfile(payload) {
    const { data } = await api.patch('/auth/me', payload);
    return data.data;
  },

  async changePassword(payload) {
    const { data } = await api.patch('/auth/change-password', payload);
    setAccessToken(data?.data?.accessToken || null);
    return data.data;
  },
};
