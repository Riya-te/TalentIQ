import { useCallback, useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { organizationsService } from '../../services/organizations.service';
import { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { USER_STATUS_OPTIONS } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';

export function AdminMembersPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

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

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Team Access"
        title="Organization Members"
        description="Manage roles and account statuses strictly within your organization."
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
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Joined</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((member) => {
                  const isSelf = member._id === user?._id;
                  const disabled = updatingId === member._id;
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
