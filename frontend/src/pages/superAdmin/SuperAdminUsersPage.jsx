import { useCallback, useEffect, useState } from 'react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDate } from '../../utils/formatters';

export function SuperAdminUsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 50 };
      if (search.trim()) params.search = search.trim();
      if (roleFilter) params.role = roleFilter;
      if (statusFilter) params.status = statusFilter;
      const { items } = await superAdminService.listUsers(params);
      setUsers(items);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load users.'));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      if (active) loadUsers();
    }, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [loadUsers]);

  const confirmStatusChange = async () => {
    if (!pendingAction) return;
    setUpdating(true);
    try {
      await superAdminService.updateUserStatus(pendingAction.user._id, {
        status: pendingAction.nextStatus,
        reason: `Super Admin updated status to ${pendingAction.nextStatus}`,
      });
      toast.success(`Account updated to ${pendingAction.nextStatus}.`);
      setPendingAction(null);
      loadUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update account status.'));
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Platform Identity"
        title="User Management"
        description="Manage all candidates, recruiters, and organization administrators across TalentIQ."
      />

      <div className="flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1">
          <Input
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="">All Roles</option>
          <option value="candidate">Candidate</option>
          <option value="recruiter">Recruiter</option>
          <option value="admin">Organization Admin</option>
          <option value="super_admin">Super Admin</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <Card>
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6"><ListSkeleton rows={5} /></div>
          ) : error ? (
            <div className="p-6"><ErrorState message={error} onRetry={loadUsers} /></div>
          ) : users.length === 0 ? (
            <div className="p-8"><EmptyState title="No users matched your filters" description="Try adjusting your search or filter selections." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Organization</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isSelf = String(u._id) === String(currentUser?._id);
                    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
                    return (
                      <tr key={u._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1020]">{u.fullName}</p>
                          <p className="text-[11px] text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={u.role === 'super_admin' ? 'indigo' : u.role === 'admin' ? 'green' : 'blue'}>
                            {u.role === 'admin' ? 'org admin' : u.role.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{u.organizationId?.name || '—'}</td>
                        <td className="px-4 py-3">
                          <Badge tone={u.status === 'active' ? 'green' : u.status === 'suspended' ? 'red' : 'neutral'}>
                            {u.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-500">{formatDate(u.createdAt)}</td>
                        <td className="px-4 py-3">
                          {isSelf ? (
                            <span className="text-[11px] text-slate-400">Current account</span>
                          ) : (
                            <Button
                              size="sm"
                              variant={u.status === 'active' ? 'dangerOutline' : 'secondary'}
                              onClick={() => setPendingAction({ user: u, nextStatus })}
                            >
                              {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={confirmStatusChange}
        title={`${pendingAction?.nextStatus === 'suspended' ? 'Suspend' : 'Reactivate'} account?`}
        description={
          pendingAction?.nextStatus === 'suspended'
            ? `Suspending ${pendingAction?.user?.email} revokes all active sessions immediately and records an audit event.`
            : `Reactivating ${pendingAction?.user?.email} restores sign-in access and records an audit event.`
        }
        confirmLabel={pendingAction?.nextStatus === 'suspended' ? 'Suspend Account' : 'Reactivate Account'}
        isLoading={updating}
      />
    </div>
  );
}
