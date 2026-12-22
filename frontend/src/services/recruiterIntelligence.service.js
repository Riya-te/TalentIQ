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

export const recruiterIntelligenceService = {
  async getAnalytics() {
    const { data } = await api.get('/recruiter/intelligence/analytics');
    return data.data;
  },

  async rankJobCandidates(jobId, params = {}) {
    const { data } = await api.get(`/recruiter/intelligence/jobs/${jobId}/rankings`, {
      params: cleanParams(params),
    });
    return data.data;
  },

  async compareCandidates(jobId, applicationIds) {
    const { data } = await api.post(`/recruiter/intelligence/jobs/${jobId}/compare`, {
      applicationIds,
    });
    return data.data;
  },
};
