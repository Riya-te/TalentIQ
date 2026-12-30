import { useCallback, useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDate, formatDateTime } from '../../utils/formatters';

export function SuperAdminUsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [pendingAction, setPendingAction] = useState(null);
  const [actionReason, setActionReason] = useState('');
  const [updating, setUpdating] = useState(false);

  const [detail, setDetail] = useState(null);
  const [loadingDetailId, setLoadingDetailId] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (search.trim()) params.search = search.trim();
      if (roleFilter) params.role = roleFilter;
      if (statusFilter) params.status = statusFilter;
      const res = await superAdminService.listUsers(params);
      setUsers(res.items);
      setMeta(res.meta || { page: 1, total: res.items.length, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load users.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter]);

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

  const openActionModal = (user, nextStatus) => {
    setPendingAction({ user, nextStatus });
    setActionReason('');
  };

  const confirmStatusChange = async (e) => {
    e.preventDefault();
    if (!pendingAction) return;
    if (pendingAction.nextStatus === 'suspended' && actionReason.trim().length < 3) {
      toast.error('Please enter a reason (at least 3 characters) to suspend this account.');
      return;
    }
    setUpdating(true);
    try {
      await superAdminService.updateUserStatus(pendingAction.user._id, {
        status: pendingAction.nextStatus,
        reason: actionReason.trim() || `Reactivated by Super Admin`,
      });
      toast.success(`Account updated to ${pendingAction.nextStatus}.`);
      setPendingAction(null);
      setActionReason('');
      loadUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update account status.'));
    } finally {
      setUpdating(false);
    }
  };

  const openDetail = async (userId) => {
    setLoadingDetailId(userId);
    try {
      setDetail(await superAdminService.getUserDetail(userId));
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to load user details.'));
    } finally {
      setLoadingDetailId('');
    }
  };

  const totalPages = Math.max(1, Number(meta.totalPages || Math.ceil((meta.total || 0) / 20) || 1));

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Platform Identity"
        title="User Management"
        description="Manage all candidates, recruiters, and organization administrators across TalentIQ. Suspending an account requires a reason and revokes all active sessions."
      />

      <div className="flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1">
          <Input
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => { setPage(1); setRoleFilter(e.target.value); }}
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
          onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}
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
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Organization</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Subscription</th>
                      <th className="px-4 py-3">Joined / Last Login</th>
                      <th className="px-4 py-3">Actions</th>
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
                          <td className="px-4 py-3">
                            {u.role === 'candidate' ? (
                              <Badge tone={u.subscriptionStatus === 'premium' ? 'indigo' : 'neutral'}>
                                {u.subscriptionStatus === 'premium' ? 'Premium' : 'Free'}
                              </Badge>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-[11px] text-slate-500">
                            <div>{formatDate(u.createdAt)}</div>
                            <div>{u.lastLoginAt ? `Last: ${formatDate(u.lastLoginAt)}` : 'Never logged in'}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <Button size="sm" variant="secondary" disabled={loadingDetailId === u._id} onClick={() => openDetail(u._id)}>
                                <Eye className="h-3 w-3" />
                                Details
                              </Button>
                              {isSelf ? (
                                <span className="self-center text-[11px] text-slate-400">Current account</span>
                              ) : (
                                <Button
                                  size="sm"
                                  variant={u.status === 'active' ? 'dangerOutline' : 'secondary'}
                                  onClick={() => openActionModal(u, nextStatus)}
                                >
                                  {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
                  <span>Page {page} of {totalPages} ({meta.total || 0} users)</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                    <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next</Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>

      {/* Suspend / Reactivate Modal with required reason */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <form onSubmit={confirmStatusChange} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#0B1020]">
              {pendingAction.nextStatus === 'suspended' ? 'Suspend account?' : 'Reactivate account?'}
            </h3>
            <p className="mt-1.5 text-xs text-slate-600">
              {pendingAction.nextStatus === 'suspended'
                ? `Suspending ${pendingAction.user.email} revokes all active sessions immediately, preserves database records, and records an audit event.`
                : `Reactivating ${pendingAction.user.email} restores sign-in access and records an audit event.`}
            </p>
            <div className="mt-4">
              <Input
                label={pendingAction.nextStatus === 'suspended' ? 'Reason (required)' : 'Reason (optional)'}
                required={pendingAction.nextStatus === 'suspended'}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Document why this account status is changing"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setPendingAction(null)}>Cancel</Button>
              <Button type="submit" variant={pendingAction.nextStatus === 'suspended' ? 'danger' : 'primary'} isLoading={updating}>
                {pendingAction.nextStatus === 'suspended' ? 'Confirm Suspend' : 'Confirm Reactivate'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* User Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1020]">{detail.user.fullName}</h3>
                <p className="text-xs text-slate-500">{detail.user.email}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Role</span><span className="font-semibold capitalize">{detail.user.role.replace('_', ' ')}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Status</span><Badge tone={detail.user.status === 'active' ? 'green' : 'red'}>{detail.user.status}</Badge></div>
              <div className="flex justify-between"><span className="text-slate-500">Organization</span><span>{detail.user.organizationId?.name || '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Registered</span><span>{formatDateTime(detail.user.createdAt)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Last Login</span><span>{detail.user.lastLoginAt ? formatDateTime(detail.user.lastLoginAt) : 'Never'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Subscription</span><span className="capitalize">{detail.subscription?.status || '—'}{detail.subscription?.expiresAt ? ` (until ${formatDate(detail.subscription.expiresAt)})` : ''}</span></div>
            </div>
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Recent Account Activity</p>
              {(detail.activityLogs || []).length === 0 ? (
                <p className="text-xs text-slate-500">No audit events recorded for this account yet.</p>
              ) : (
                <div className="space-y-2">
                  {detail.activityLogs.map((log) => (
                    <div key={log._id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold">{log.action}</span>
                        <span className="text-[10px] text-slate-500">{formatDateTime(log.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-slate-600">{log.summary}</p>
                      {log.reason && <p className="mt-0.5 text-[11px] text-slate-500">Reason: {log.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <Button size="sm" onClick={() => setDetail(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
