import api from './api';

export const interviewsService = {
  async listMy() {
    const { data } = await api.get('/interviews/my');
    return data.data?.interviews || [];
  },

  async listOrg(params = {}) {
    const { data } = await api.get('/interviews', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async schedule(payload) {
    const { data } = await api.post('/interviews', payload);
    return data.data?.interview;
  },

  async update(id, payload) {
    const { data } = await api.patch(`/interviews/${id}`, payload);
    return data.data?.interview;
  },

  async submitFeedback(id, payload) {
    const { data } = await api.post(`/interviews/${id}/feedback`, payload);
    return data.data?.interview;
  },
};
