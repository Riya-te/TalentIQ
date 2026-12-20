import api from './api';

function cleanParams(params = {}) {
  const cleaned = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value;
    }
  });
  return cleaned;
}

export const applicationsService = {
  async apply(payload) {
    const { data } = await api.post('/applications', payload);
    return data.data?.application;
  },

  async listMine(params = {}) {
    const { data } = await api.get('/applications/me', { params: cleanParams(params) });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async getById(applicationId) {
    const { data } = await api.get(`/applications/${applicationId}`);
    return data.data?.application;
  },

  async withdraw(applicationId) {
    const { data } = await api.patch(`/applications/${applicationId}/withdraw`);
    return data.data?.application;
  },

  async updateStatus(applicationId, payload) {
    const { data } = await api.patch(`/applications/${applicationId}/status`, payload);
    return data.data?.application;
  },

  async updateNotes(applicationId, recruiterNotes) {
    const { data } = await api.patch(`/applications/${applicationId}/notes`, {
      recruiterNotes,
    });
    return data.data?.application;
  },
};
