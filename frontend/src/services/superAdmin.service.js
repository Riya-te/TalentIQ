import api from './api';

export const superAdminService = {
  async getOverview() {
    const { data } = await api.get('/super-admin/overview');
    return data.data;
  },

  async listPayments(params = {}) {
    const { data } = await api.get('/super-admin/payments', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async listRefunds(params = {}) {
    const { data } = await api.get('/super-admin/refunds', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async recordRefund(payload) {
    const { data } = await api.post('/super-admin/refunds', payload);
    return data.data;
  },

  async listInvoices(params = {}) {
    const { data } = await api.get('/super-admin/invoices', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async getSubscriptions() {
    const { data } = await api.get('/super-admin/subscriptions');
    return data.data;
  },

  async listUsers(params = {}) {
    const { data } = await api.get('/super-admin/users', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async updateUserStatus(userId, payload) {
    const { data } = await api.patch(`/super-admin/users/${userId}/status`, payload);
    return data.data?.user;
  },

  async listOrganizations(params = {}) {
    const { data } = await api.get('/super-admin/organizations', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async updateOrganizationVerification(orgId, payload) {
    const { data } = await api.patch(`/super-admin/organizations/${orgId}/verification`, payload);
    return data.data?.organization;
  },

  async updateOrganizationStatus(orgId, payload) {
    const { data } = await api.patch(`/super-admin/organizations/${orgId}/status`, payload);
    return data.data?.organization;
  },

  async listExpenses(params = {}) {
    const { data } = await api.get('/super-admin/expenses', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async createExpense(payload) {
    const { data } = await api.post('/super-admin/expenses', payload);
    return data.data?.expense;
  },

  async deleteExpense(expenseId) {
    const { data } = await api.delete(`/super-admin/expenses/${expenseId}`);
    return data.data;
  },

  async getUsage() {
    const { data } = await api.get('/super-admin/usage');
    return data.data;
  },

  async getAssessments() {
    const { data } = await api.get('/super-admin/assessments');
    return data.data;
  },

  async listAuditLogs(params = {}) {
    const { data } = await api.get('/super-admin/audit-logs', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },
};
