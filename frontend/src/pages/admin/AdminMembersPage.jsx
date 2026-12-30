import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import { organizationsService } from '../../services/organizations.service';
import { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card } from '../../components/ui/Card';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { USER_STATUS_OPTIONS } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';

const PERMISSION_FIELDS = [
  { key: 'canManageJobs', label: 'Manage Jobs', hint: 'Create, edit & publish org jobs' },
  { key: 'canCreateQuestions', label: 'Create Questions', hint: 'Author custom org MCQ questions' },
  { key: 'canBrowseGlobalLibrary', label: 'Browse Global Library', hint: 'Preview approved global questions' },
  { key: 'canAssignAssessments', label: 'Assign Assessments', hint: 'Send assessments to applicants' },
  { key: 'canViewAssessmentResults', label: 'View Results', hint: 'Review scores & topic breakdowns' },
  { key: 'canManageOrgAssessments', label: 'Build Assessments', hint: 'Create & publish org assessments' },
];

const DEFAULT_PERMS = {
  canManageJobs: true,
  canCreateQuestions: true,
  canBrowseGlobalLibrary: true,
  canAssignAssessments: true,
  canViewAssessmentResults: true,
  canManageOrgAssessments: false,
};

export function AdminMembersPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [permDraft, setPermDraft] = useState(DEFAULT_PERMS);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await organizationsService.listMembers();
      setMembers(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load organization members.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadMembers();
    });
    return () => {
      active = false;
    };
  }, [loadMembers]);

  const handleRoleChange = async (memberId, nextRole) => {
    setUpdatingId(memberId);
    try {
      const updated = await organizationsService.updateMemberRole(memberId, nextRole);
      setMembers((prev) => prev.map((m) => (m._id === memberId ? updated : m)));
      toast.success('Member role updated. Active sessions were rotated.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update member role.'));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStatusChange = async (memberId, nextStatus) => {
    setUpdatingId(memberId);
    try {
      const updated = await organizationsService.updateMemberStatus(memberId, nextStatus);
      setMembers((prev) => prev.map((m) => (m._id === memberId ? updated : m)));
      toast.success(`Member status updated to "${nextStatus}".`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update member status.'));
    } finally {
      setUpdatingId(null);
    }
  };

  const openPermissions = (member) => {
    setEditingMemberId(member._id);
    setPermDraft({ ...DEFAULT_PERMS, ...(member.permissions || {}) });
  };

  const handleSavePermissions = async (memberId) => {
    setUpdatingId(memberId);
    try {
      const updated = await organizationsService.updateMemberPermissions(memberId, permDraft);
      setMembers((prev) => prev.map((m) => (m._id === memberId ? updated : m)));
      setEditingMemberId(null);
      toast.success('Recruiter permissions updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update recruiter permissions.'));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Team Access"
        title="Organization Members"
        description="Manage roles, account statuses, and granular recruiter operational permissions strictly within your organization."
      />

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadMembers} />
      ) : members.length === 0 ? (
        <EmptyState icon={Users} title="No members found" />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Joined</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Recruiter Permissions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((member) => {
                  const isSelf = member._id === user?._id;
                  const disabled = updatingId === member._id;
                  const isRecruiter = member.role === 'recruiter';
                  const mergedPerms = { ...DEFAULT_PERMS, ...(member.permissions || {}) };
                  const enabledCount = PERMISSION_FIELDS.filter((f) => mergedPerms[f.key]).length;
                  return (
                    <tr key={member._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {member.fullName}{' '}
                          {isSelf && <span className="text-xs font-normal text-slate-400">(you)</span>}
                        </p>
                        <p className="text-xs text-slate-500">{member.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                        {formatDate(member.createdAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <select
                          aria-label={`Role for ${member.fullName}`}
                          value={member.role}
                          disabled={disabled}
                          onChange={(e) => handleRoleChange(member._id, e.target.value)}
                          className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                        >
                          <option value="admin">Admin</option>
                          <option value="recruiter">Recruiter</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={member.status} type="user" />
                          {!isSelf && (
                            <select
                              aria-label={`Status for ${member.fullName}`}
                              value={member.status}
                              disabled={disabled}
                              onChange={(e) => handleStatusChange(member._id, e.target.value)}
                              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                            >
                              {USER_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {isRecruiter ? (
                          <div className="flex items-center gap-2">
                            <Badge tone="blue">{enabledCount}/6 enabled</Badge>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={disabled}
                              onClick={() => openPermissions(member)}
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Configure
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Full org admin access</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editingMemberId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1020]/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#0B1020]">Configure Recruiter Permissions</h3>
            <p className="mt-1 text-xs text-slate-500">
              Changes take effect immediately on the recruiter&apos;s API requests. Assessment builder stays off by default (least privilege).
            </p>
            <div className="mt-4 space-y-2.5">
              {PERMISSION_FIELDS.map((field) => (
                <label
                  key={field.key}
                  className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 hover:border-blue-200 hover:bg-[#EEF3FF]/40"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0B1020]">{field.label}</p>
                    <p className="text-xs text-slate-500">{field.hint}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(permDraft[field.key])}
                    onChange={(e) => setPermDraft((p) => ({ ...p, [field.key]: e.target.checked }))}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-[#3563F6] focus:ring-[#3563F6]"
                  />
                </label>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingMemberId(null)}>Cancel</Button>
              <Button
                isLoading={updatingId === editingMemberId}
                onClick={() => handleSavePermissions(editingMemberId)}
              >
                Save Permissions
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
