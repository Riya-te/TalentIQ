import api from './api';

export const reportsService = {
  async getRecruiterReport() {
    const { data } = await api.get('/recruiter/reports');
    return data.data;
  },

  async getOrganizationReport() {
    const { data } = await api.get('/organization/reports');
    return data.data;
  },

  async getConsolidatedOrgReport() {
    const { data } = await api.get('/super-admin/reports/organizations');
    return data.data?.organizations || [];
  },
};
