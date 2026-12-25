import api from './api';

/**
 * Centralized Axios client for TalentIQ AI Companion endpoints.
 * Backend routes (/api/v1/chat/*) will be connected in Phase 2.
 * All LLM API keys stay strictly on the Express server.
 */
export const chatService = {
  async listConversations(params = {}) {
    const { data } = await api.get('/chat/conversations', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async createConversation({ mode = 'career', title } = {}) {
    const payload = { mode };
    if (title) payload.title = title;
    const { data } = await api.post('/chat/conversations', payload);
    return data.data?.conversation;
  },

  async getConversation(conversationId) {
    const { data } = await api.get(`/chat/conversations/${conversationId}`);
    return data.data?.conversation;
  },

  async sendMessage(conversationId, content, { signal } = {}) {
    const { data } = await api.post(
      `/chat/conversations/${conversationId}/messages`,
      { content },
      { timeout: 65000, ...(signal ? { signal } : {}) }
    );
    return data.data;
  },

  async regenerateLastResponse(conversationId, { signal } = {}) {
    const { data } = await api.post(
      `/chat/conversations/${conversationId}/regenerate`,
      {},
      { timeout: 65000, ...(signal ? { signal } : {}) }
    );
    return data.data;
  },

  async deleteConversation(conversationId) {
    const { data } = await api.delete(`/chat/conversations/${conversationId}`);
    return data.data;
  },
};
