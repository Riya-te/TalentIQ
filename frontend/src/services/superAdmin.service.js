import api from './api';

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const superAdminService = {
  async getOverview() {
    const { data } = await api.get('/super-admin/overview');
    return data.data;
  },

  async getFinancialReport() {
    const { data } = await api.get('/super-admin/reports/financial');
    return data.data;
  },

  async getConsolidatedOrgReport() {
    const { data } = await api.get('/super-admin/reports/organizations');
    return data.data?.organizations || [];
  },

  async listPayments(params = {}) {
    const { data } = await api.get('/super-admin/payments', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async getPaymentDetail(paymentId) {
    const { data } = await api.get(`/super-admin/payments/${paymentId}`);
    return data.data;
  },

  async exportPaymentsCsv(params = {}) {
    const res = await api.get('/super-admin/payments/export', { params, responseType: 'blob' });
    triggerBlobDownload(res.data, 'talentiq-payments-report.csv');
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

  async generateInvoice(paymentId) {
    const { data } = await api.post('/super-admin/invoices/generate', { paymentId });
    return data.data;
  },

  async downloadInvoice(invoiceId, filename = 'talentiq-receipt.html') {
    const res = await api.get(`/super-admin/invoices/${invoiceId}/download`, { responseType: 'blob' });
    triggerBlobDownload(res.data, filename);
  },

  async getSubscriptions(params = {}) {
    const { data } = await api.get('/super-admin/subscriptions', { params });
    return data.data;
  },

  async listUsers(params = {}) {
    const { data } = await api.get('/super-admin/users', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async getUserDetail(userId) {
    const { data } = await api.get(`/super-admin/users/${userId}`);
    return data.data;
  },

  async updateUserStatus(userId, payload) {
    const { data } = await api.patch(`/super-admin/users/${userId}/status`, payload);
    return data.data?.user;
  },

  async listOrganizations(params = {}) {
    const { data } = await api.get('/super-admin/organizations', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async getOrganizationDetail(orgId) {
    const { data } = await api.get(`/super-admin/organizations/${orgId}`);
    return data.data;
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

  async getUsage(params = {}) {
    const { data } = await api.get('/super-admin/usage', { params });
    return data.data;
  },

  async listUsageEvents(params = {}) {
    const { data } = await api.get('/super-admin/usage/events', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async getAssessments() {
    const { data } = await api.get('/super-admin/assessments');
    return data.data;
  },

  async listAuditLogs(params = {}) {
    const { data } = await api.get('/super-admin/audit-logs', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },

  async exportAuditLogsCsv(params = {}) {
    const res = await api.get('/super-admin/audit-logs/export', { params, responseType: 'blob' });
    triggerBlobDownload(res.data, 'talentiq-audit-logs.csv');
  },

  async getSettings() {
    const { data } = await api.get('/super-admin/settings');
    return data.data;
  },

  async updateSettings(payload) {
    const { data } = await api.patch('/super-admin/settings', payload);
    return data.data;
  },
};
