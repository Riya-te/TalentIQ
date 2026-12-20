import api from './api';

export const intelligenceService = {
  async listTargetRoles() {
    const { data } = await api.get('/intelligence/roles');
    return data.data || { presetRoles: [], jobListings: [] };
  },

  async parseResume(resumeId, { forceOcr = false } = {}) {
    const payload = {};
    if (resumeId) payload.resumeId = resumeId;
    if (forceOcr) payload.forceOcr = true;
    const { data } = await api.post('/intelligence/parse', payload);
    return data.data?.analysis;
  },

  async analyzeSkillGap(payload) {
    const { data } = await api.post('/intelligence/analyze', payload);
    return data.data?.analysis;
  },

  async getLatestAnalysis() {
    const { data } = await api.get('/intelligence/analyses/latest');
    return data.data?.analysis;
  },

  async listAnalyses(params = {}) {
    const { data } = await api.get('/intelligence/analyses', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async searchYoutube({ skill, level = 'beginner', maxResults = 4 }) {
    const { data } = await api.get('/intelligence/youtube', {
      params: { skill, level, maxResults },
    });
    return data.data;
  },

  async generateRoadmap({ analysisId, level = 'beginner', maxVideosPerSkill = 3 }) {
    const { data } = await api.post('/intelligence/roadmaps', {
      analysisId,
      level,
      maxVideosPerSkill,
    });
    return data.data?.roadmap;
  },

  async listRoadmaps() {
    const { data } = await api.get('/intelligence/roadmaps');
    return data.data?.roadmaps || [];
  },

  async updateRoadmapItem(roadmapId, itemId, payload) {
    const { data } = await api.patch(`/intelligence/roadmaps/${roadmapId}/items/${itemId}`, payload);
    return data.data?.roadmap;
  },
};
