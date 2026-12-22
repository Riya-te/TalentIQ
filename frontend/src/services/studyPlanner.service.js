import api from './api';

export const studyPlannerService = {
  async listTopics(params = {}) {
    const { data } = await api.get('/study-planner/topics', { params });
    return {
      items: data.data?.items || [],
      stats: data.data?.stats || {
        total: 0,
        notStarted: 0,
        revising: 0,
        completed: 0,
        completionPercentage: 0,
        dueForRevision: 0,
      },
    };
  },

  async createTopic(payload) {
    const { data } = await api.post('/study-planner/topics', payload);
    return data.data;
  },

  async updateTopic(topicId, payload) {
    const { data } = await api.patch(`/study-planner/topics/${topicId}`, payload);
    return data.data;
  },

  async deleteTopic(topicId) {
    const { data } = await api.delete(`/study-planner/topics/${topicId}`);
    return data.data;
  },
};
