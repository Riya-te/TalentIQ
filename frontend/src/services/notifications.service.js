import api from './api';

export const notificationsService = {
  async listMyNotifications(params = {}) {
    const { data } = await api.get('/notifications', { params });
    return {
      items: data.data?.items || [],
      unreadCount: data.data?.unreadCount ?? 0,
      meta: data.meta || {},
    };
  },

  async markAsRead(notificationId) {
    const { data } = await api.patch(`/notifications/${notificationId}/read`);
    return data.data;
  },

  async markAllAsRead() {
    const { data } = await api.patch('/notifications/read-all');
    return data.data;
  },
};
