import api from './api';

export const organizationsService = {
  async get() {
    const { data } = await api.get('/organization');
    return data.data?.organization;
  },

  async getOverview() {
    const { data } = await api.get('/organization/overview');
    return data.data;
  },

  async update(payload) {
    const { data } = await api.patch('/organization', payload);
    return data.data?.organization;
  },

  async listMembers() {
    const { data } = await api.get('/organization/members');
    return data.data?.members || [];
  },

  async updateMemberStatus(memberId, status) {
    const { data } = await api.patch(`/organization/members/${memberId}/status`, { status });
    return data.data?.member;
  },

  async updateMemberRole(memberId, role) {
    const { data } = await api.patch(`/organization/members/${memberId}/role`, { role });
    return data.data?.member;
  },

  async updateMemberPermissions(memberId, permissions) {
    const { data } = await api.patch(`/organization/members/${memberId}/permissions`, permissions);
    return data.data?.member;
  },

  async getReports() {
    const { data } = await api.get('/organization/reports');
    return data.data;
  },

  async getBilling() {
    const { data } = await api.get('/organization/billing');
    return data.data;
  },

  async updatePolicies(policies) {
    const { data } = await api.patch('/organization/policies', policies);
    return data.data?.policies;
  },

  async listInvitations() {
    const { data } = await api.get('/organization/invitations');
    return data.data?.invitations || [];
  },

  async createInvitation(email) {
    const { data } = await api.post('/organization/invitations', { email });
    return data.data;
  },

  async revokeInvitation(invitationId) {
    const { data } = await api.delete(`/organization/invitations/${invitationId}`);
    return data.data?.invitation;
  },
};
