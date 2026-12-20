import api from './api';

export const candidatesService = {
  async getMyProfile() {
    const { data } = await api.get('/candidates/me');
    return data.data?.profile;
  },

  async updateMyProfile(payload) {
    const { data } = await api.patch('/candidates/me', payload);
    return data.data?.profile;
  },

  async getCandidateProfile(candidateId) {
    const { data } = await api.get(`/candidates/${candidateId}/profile`);
    return data.data?.profile;
  },
};
