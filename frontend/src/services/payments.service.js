import api from './api';

export const paymentsService = {
  async getPlansAndSubscription() {
    const { data } = await api.get('/payments/plans');
    return data.data;
  },

  async createOrder(planId = 'premium_monthly') {
    const { data } = await api.post('/payments/create-order', { planId });
    return data.data;
  },

  async verifyPayment(payload) {
    const { data } = await api.post('/payments/verify', payload);
    return data.data;
  },

  async recordFailure(razorpayOrderId, reason = '') {
    const { data } = await api.post('/payments/failure', {
      razorpay_order_id: razorpayOrderId,
      reason,
    });
    return data.data;
  },
};
