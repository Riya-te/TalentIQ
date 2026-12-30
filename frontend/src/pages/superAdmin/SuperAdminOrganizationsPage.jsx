import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Eye, X, XCircle } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDate, formatDateTime } from '../../utils/formatters';

export function SuperAdminOrganizationsPage() {
  const toast = useToast();
  const [orgs, setOrgs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [verificationFilter, setVerificationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busyId, setBusyId] = useState('');

  const [detail, setDetail] = useState(null);
  const [orgReport, setOrgReport] = useState([]);
  const [pendingAction, setPendingAction] = useState(null); // { org, type: 'verify'|'status', value }
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadOrgs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (search.trim()) params.search = search.trim();
      if (verificationFilter) params.verificationStatus = verificationFilter;
      if (statusFilter) params.status = statusFilter;
      const [res, rep] = await Promise.all([
        superAdminService.listOrganizations(params),
        superAdminService.getConsolidatedOrgReport().catch(() => []),
      ]);
      setOrgs(res.items);
      setOrgReport(rep);
      setMeta(res.meta || { page: 1, total: res.items.length, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load organizations.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, verificationFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      if (active) loadOrgs();
    }, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [loadOrgs]);

  const confirmAction = async (e) => {
    e.preventDefault();
    if (!pendingAction) return;
    setSubmitting(true);
    try {
      if (pendingAction.type === 'verify') {
        await superAdminService.updateOrganizationVerification(pendingAction.org._id, {
          verificationStatus: pendingAction.value,
          notes: reason.trim() || `Updated by Super Admin to ${pendingAction.value}`,
        });
        toast.success(`${pendingAction.org.name} marked ${pendingAction.value}.`);
      } else {
        await superAdminService.updateOrganizationStatus(pendingAction.org._id, {
          status: pendingAction.value,
          reason: reason.trim() || `Updated by Super Admin to ${pendingAction.value}`,
        });
        toast.success(`${pendingAction.org.name} status updated to ${pendingAction.value}.`);
      }
      setPendingAction(null);
      setReason('');
      loadOrgs();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update organization.'));
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (orgId) => {
    setBusyId(orgId);
    try {
      setDetail(await superAdminService.getOrganizationDetail(orgId));
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to load organization details.'));
    } finally {
      setBusyId('');
    }
  };

  const totalPages = Math.max(1, Number(meta.totalPages || Math.ceil((meta.total || 0) / 20) || 1));

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Tenant Registry"
        title="Organization Management"
        description="Verify or reject hiring organizations, monitor team activity, and manage tenant account status with full audit logging."
      />

      <div className="flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1">
          <Input
            placeholder="Search by company name, email, or industry..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
          />
        </div>
        <select
          value={verificationFilter}
          onChange={(e) => { setPage(1); setVerificationFilter(e.target.value); }}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="">All Verification</option>
          <option value="verified">Verified</option>
          <option value="pending">Pending</option>
          <option value="unverified">Unverified</option>
          <option value="rejected">Rejected</option>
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
            <div className="p-6"><ListSkeleton rows={4} /></div>
          ) : error ? (
            <div className="p-6"><ErrorState message={error} onRetry={loadOrgs} /></div>
          ) : orgs.length === 0 ? (
            <div className="p-8"><EmptyState title="No organizations found" description="Registered companies will appear here." /></div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Organization</th>
                      <th className="px-4 py-3">Activity</th>
                      <th className="px-4 py-3">Verification</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Joined</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orgs.map((org) => (
                      <tr key={org._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1020]">{org.name}</p>
                          <p className="text-[11px] text-slate-500">{org.companyEmail}{org.industry ? ` · ${org.industry}` : ''}</p>
                          {org.website && /^https?:\/\//i.test(org.website) && (
                            <a href={org.website} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#3563F6] hover:underline">
                              Website <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">
                          {org.memberCount ?? 0} members · {org.jobCount ?? 0} jobs · {org.applicationCount ?? 0} apps
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={org.verificationStatus === 'verified' ? 'green' : org.verificationStatus === 'rejected' ? 'red' : org.verificationStatus === 'pending' ? 'amber' : 'neutral'}>
                            {org.verificationStatus || 'unverified'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={org.status === 'active' ? 'green' : org.status === 'suspended' ? 'red' : 'neutral'}>
                            {org.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-500">{formatDate(org.createdAt)}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <Button size="sm" variant="secondary" disabled={busyId === org._id} onClick={() => openDetail(org._id)}>
                              <Eye className="h-3 w-3" />
                              Details
                            </Button>
                            {org.verificationStatus !== 'verified' && (
                              <Button size="sm" variant="secondary" onClick={() => { setPendingAction({ org, type: 'verify', value: 'verified' }); setReason(''); }}>
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                Verify
                              </Button>
                            )}
                            {org.verificationStatus !== 'rejected' && (
                              <Button size="sm" variant="secondary" onClick={() => { setPendingAction({ org, type: 'verify', value: 'rejected' }); setReason(''); }}>
                                <XCircle className="h-3 w-3 text-rose-500" />
                                Reject
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant={org.status === 'active' ? 'dangerOutline' : 'secondary'}
                              onClick={() => { setPendingAction({ org, type: 'status', value: org.status === 'active' ? 'suspended' : 'active' }); setReason(''); }}
                            >
                              {org.status === 'active' ? 'Suspend' : 'Activate'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
                  <span>Page {page} of {totalPages} ({meta.total || 0} organizations)</span>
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

      {/* Consolidated Platform-Wide Organization Oversight Report */}
      {orgReport.length > 0 && (
        <Card>
          <CardBody className="p-0">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-bold text-[#0B1020]">Consolidated Organization Oversight Report</h2>
              <p className="text-xs text-slate-500">Aggregated cross-tenant counts only — private interview notes, resumes, and answer keys are never exposed.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Organization</th>
                    <th className="px-4 py-3">Recruiters</th>
                    <th className="px-4 py-3">Jobs (Pub / Total)</th>
                    <th className="px-4 py-3">Applications</th>
                    <th className="px-4 py-3">Selected</th>
                    <th className="px-4 py-3">Org Assessments</th>
                    <th className="px-4 py-3">Avg Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orgReport.map((row) => (
                    <tr key={row._id}>
                      <td className="px-4 py-3 font-semibold text-[#0B1020]">{row.name}</td>
                      <td className="px-4 py-3 tabular-nums">{row.recruiters}</td>
                      <td className="px-4 py-3 tabular-nums">{row.jobsPublished} / {row.jobsTotal}</td>
                      <td className="px-4 py-3 tabular-nums">{row.applicationsTotal}</td>
                      <td className="px-4 py-3 tabular-nums">{row.hiredCount}</td>
                      <td className="px-4 py-3 tabular-nums">{row.orgAssessments} ({row.completedAttempts} done)</td>
                      <td className="px-4 py-3 tabular-nums">{row.averageScore}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Confirm Action Modal */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <form onSubmit={confirmAction} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#0B1020]">
              {pendingAction.type === 'verify'
                ? `Mark ${pendingAction.org.name} as ${pendingAction.value}?`
                : `${pendingAction.value === 'suspended' ? 'Suspend' : 'Activate'} ${pendingAction.org.name}?`}
            </h3>
            <p className="mt-1.5 text-xs text-slate-600">This administrative action is logged to the append-only Audit Log.</p>
            <div className="mt-4">
              <Input
                label="Notes / Reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Document the reason for this change"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setPendingAction(null)}>Cancel</Button>
              <Button type="submit" variant={pendingAction.value === 'suspended' || pendingAction.value === 'rejected' ? 'danger' : 'primary'} isLoading={submitting}>
                Confirm
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Org Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1020]">{detail.organization.name}</h3>
                <p className="text-xs text-slate-500">{detail.organization.companyEmail}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Industry</span><span>{detail.organization.industry || '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Verification</span><Badge tone={detail.organization.verificationStatus === 'verified' ? 'green' : detail.organization.verificationStatus === 'rejected' ? 'red' : 'neutral'}>{detail.organization.verificationStatus}</Badge></div>
              <div className="flex justify-between"><span className="text-slate-500">Status</span><Badge tone={detail.organization.status === 'active' ? 'green' : 'red'}>{detail.organization.status}</Badge></div>
              <div className="flex justify-between"><span className="text-slate-500">Recruiters / Members</span><span>{detail.organization.memberCount}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Jobs / Applications</span><span>{detail.organization.jobCount} / {detail.organization.applicationCount}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Billing</span><Badge tone="amber">Not enforced</Badge></div>
            </div>
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Organization Activity History</p>
              {(detail.activityLogs || []).length === 0 ? (
                <p className="text-xs text-slate-500">No organization audit events recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {detail.activityLogs.map((log) => (
                    <div key={log._id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold">{log.action}</span>
                        <span className="text-[10px] text-slate-500">{formatDateTime(log.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-slate-600">{log.summary}</p>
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
