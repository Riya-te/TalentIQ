import api from './api';

export const assessmentsService = {
  // Candidate APIs
  async listAvailable(params = {}) {
    const { data } = await api.get('/assessments', { params });
    return data.data;
  },
  async getDetails(id) {
    const { data } = await api.get(`/assessments/${id}`);
    return data.data;
  },
  async startAttempt(id, payload = {}) {
    const { data } = await api.post(`/assessments/${id}/start`, payload);
    return data.data;
  },
  async saveAnswers(attemptId, payload) {
    const { data } = await api.put(`/assessments/attempts/${attemptId}/answers`, payload);
    return data.data;
  },
  async submitAttempt(attemptId, payload = {}) {
    const { data } = await api.post(`/assessments/attempts/${attemptId}/submit`, payload);
    return data.data;
  },
  async listMyAttempts(params = {}) {
    const { data } = await api.get('/assessments/attempts', { params });
    return data.data;
  },
  async getMyAttemptResult(attemptId) {
    const { data } = await api.get(`/assessments/attempts/${attemptId}/result`);
    return data.data;
  },
  async listMyCoupons() {
    const { data } = await api.get('/assessments/coupons');
    return data.data?.coupons || [];
  },

  // Organization Admin APIs
  async listGlobalLibrary(params = {}) {
    const { data } = await api.get('/organization/assessments/library/questions', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },
  async listOrgQuestions(params = {}) {
    const { data } = await api.get('/organization/assessments/questions', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },
  async createOrgQuestion(payload) {
    const { data } = await api.post('/organization/assessments/questions', payload);
    return data.data?.question;
  },
  async updateOrgQuestion(id, payload) {
    const { data } = await api.patch(`/organization/assessments/questions/${id}`, payload);
    return data.data?.question;
  },
  async deleteOrgQuestion(id) {
    const { data } = await api.delete(`/organization/assessments/questions/${id}`);
    return data.data;
  },
  async listOrgAssessments() {
    const { data } = await api.get('/organization/assessments');
    return data.data?.assessments || [];
  },
  async createOrgAssessment(payload) {
    const { data } = await api.post('/organization/assessments', payload);
    return data.data?.assessment;
  },
  async updateOrgAssessment(id, payload) {
    const { data } = await api.patch(`/organization/assessments/${id}`, payload);
    return data.data?.assessment;
  },
  async assignOrgAssessment(id, payload) {
    const { data } = await api.post(`/organization/assessments/${id}/assignments`, payload);
    return data.data?.assignment;
  },
  async listOrgAssignments(params = {}) {
    const { data } = await api.get('/organization/assessments/assignments', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },
  async getOrgAnalytics() {
    const { data } = await api.get('/organization/assessments/analytics');
    return data.data;
  },
  async exportOrgAnalyticsCsv() {
    const res = await api.get('/organization/assessments/analytics/export', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'talentiq-org-assessments.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // Recruiter APIs (permission-gated primary operator)
  async listRecruiterLibrary(params = {}) {
    const { data } = await api.get('/recruiter/assessments/library/questions', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },
  async listRecruiterQuestions(params = {}) {
    const { data } = await api.get('/recruiter/assessments/questions', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },
  async createRecruiterQuestion(payload) {
    const { data } = await api.post('/recruiter/assessments/questions', payload);
    return data.data?.question;
  },
  async updateRecruiterQuestion(id, payload) {
    const { data } = await api.patch(`/recruiter/assessments/questions/${id}`, payload);
    return data.data?.question;
  },
  async listRecruiterAssessments() {
    const { data } = await api.get('/recruiter/assessments');
    return data.data?.assessments || [];
  },
  async createRecruiterAssessment(payload) {
    const { data } = await api.post('/recruiter/assessments', payload);
    return data.data?.assessment;
  },
  async updateRecruiterAssessment(id, payload) {
    const { data } = await api.patch(`/recruiter/assessments/${id}`, payload);
    return data.data?.assessment;
  },
  async listRecruiterAssignments(params = {}) {
    const { data } = await api.get('/recruiter/assessments/assignments', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },
  async assignRecruiterAssessment(id, payload) {
    const { data } = await api.post(`/recruiter/assessments/${id}/assignments`, payload);
    return data.data?.assignment;
  },
  async getRecruiterAttemptResult(attemptId) {
    const { data } = await api.get(`/recruiter/assessments/attempts/${attemptId}/result`);
    return data.data;
  },

  // Super Admin APIs
  async getAdminAnalytics() {
    const { data } = await api.get('/super-admin/assessments/analytics');
    return data.data;
  },
  async listAdminQuestions(params = {}) {
    const { data } = await api.get('/super-admin/assessments/questions', { params });
    return { items: data.data || [], meta: data.meta || {} };
  },
  async generateQuestions(payload) {
    const { data } = await api.post('/super-admin/assessments/questions/generate', payload);
    return data.data;
  },
  async createAdminQuestion(payload) {
    const { data } = await api.post('/super-admin/assessments/questions', payload);
    return data.data?.question;
  },
  async updateAdminQuestion(id, payload) {
    const { data } = await api.patch(`/super-admin/assessments/questions/${id}`, payload);
    return data.data?.question;
  },
  async deleteAdminQuestion(id) {
    const { data } = await api.delete(`/super-admin/assessments/questions/${id}`);
    return data.data;
  },
  async createAdminAssessment(payload) {
    const { data } = await api.post('/super-admin/assessments', payload);
    return data.data?.assessment;
  },
  async updateAdminAssessment(id, payload) {
    const { data } = await api.patch(`/super-admin/assessments/${id}`, payload);
    return data.data?.assessment;
  },
  async getAdminDiscounts(params = {}) {
    const { data } = await api.get('/super-admin/assessments/discounts', { params });
    return data.data;
  },
  async getAdminConfiguration() {
    const { data } = await api.get('/super-admin/assessments/configuration');
    return data.data?.configuration;
  },
  async updateAdminConfiguration(payload) {
    const { data } = await api.patch('/super-admin/assessments/configuration', payload);
    return data.data?.configuration;
  },
};
