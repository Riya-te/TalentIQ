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

export const jobsService = {
  async listPublic(params = {}) {
    const { data } = await api.get('/jobs', { params: cleanParams(params) });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async searchPublic(params = {}) {
    const { data } = await api.get('/jobs/search', { params: cleanParams(params) });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async getPublicById(jobId) {
    const { data } = await api.get(`/jobs/${jobId}/public`);
    return data.data?.job;
  },

  async listManage(params = {}) {
    const { data } = await api.get('/jobs/manage', { params: cleanParams(params) });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async getById(jobId) {
    const { data } = await api.get(`/jobs/${jobId}`);
    return data.data?.job;
  },

  async create(payload) {
    const { data } = await api.post('/jobs', payload);
    return data.data?.job;
  },

  async update(jobId, payload) {
    const { data } = await api.patch(`/jobs/${jobId}`, payload);
    return data.data?.job;
  },

  async updateStatus(jobId, status) {
    const { data } = await api.patch(`/jobs/${jobId}/status`, { status });
    return data.data?.job;
  },

  async remove(jobId) {
    const { data } = await api.delete(`/jobs/${jobId}`);
    return data.data;
  },

  async listApplications(jobId, params = {}) {
    const { data } = await api.get(`/jobs/${jobId}/applications`, {
      params: cleanParams(params),
    });
    return { items: data.data || [], meta: data.meta || {} };
  },
};
