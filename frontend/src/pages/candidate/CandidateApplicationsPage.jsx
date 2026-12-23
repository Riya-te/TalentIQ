import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase } from 'lucide-react';
import { applicationsService } from '../../services/applications.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card } from '../../components/ui/Card';
import { Select } from '../../components/ui/Select';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { APPLICATION_STATUS_OPTIONS, WITHDRAWABLE_STATUSES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';

export function CandidateApplicationsPage() {
  const toast = useToast();
  const [apps, setApps] = useState([]);
  const [meta, setMeta] = useState({});
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await applicationsService.listMine({
        page,
        limit: 10,
        status: statusFilter || undefined,
      });
      setApps(result.items);
      setMeta(result.meta);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load your applications.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadApplications();
    });
    return () => {
      active = false;
    };
  }, [loadApplications]);

  const handleWithdraw = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);
    try {
      await applicationsService.withdraw(withdrawTarget._id);
      toast.success('Application withdrawn.');
      setWithdrawTarget(null);
      await loadApplications();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to withdraw application.'));
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Application Tracking"
        title="My Applications"
        description="Track status updates across every organization you have applied to."
        action={
          <div className="w-52 rounded-xl bg-white p-1 shadow-xs">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              placeholder="All statuses"
              options={APPLICATION_STATUS_OPTIONS}
            />
          </div>
        }
      />

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadApplications} />
      ) : apps.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No applications found"
          description="Apply to published jobs to see them tracked here."
          action={
            <Link to="/candidate/jobs">
              <Button size="sm">Browse Jobs</Button>
            </Link>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Job</th>
                  <th className="px-5 py-3">Company</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Applied</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {apps.map((app) => {
                  const job = app.jobId && typeof app.jobId === 'object' ? app.jobId : null;
                  const org =
                    app.organizationId && typeof app.organizationId === 'object'
                      ? app.organizationId
                      : null;
                  const canWithdraw = WITHDRAWABLE_STATUSES.includes(app.status);
                  return (
                    <tr key={app._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        <Link to={`/candidate/applications/${app._id}`} className="hover:text-blue-600">
                          {job?.title || 'Job Listing'}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{org?.name || '—'}</td>
                      <td className="px-5 py-3.5 text-slate-600">{job?.location || '—'}</td>
                      <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                        {formatDate(app.appliedAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={app.status} type="application" />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {job?._id && (
                            <Link to={`/jobs/${job._id}`}>
                              <Button variant="ghost" size="sm">Job</Button>
                            </Link>
                          )}
                          <Link to={`/candidate/applications/${app._id}`}>
                            <Button variant="secondary" size="sm">View</Button>
                          </Link>
                          {canWithdraw && (
                            <Button
                              variant="dangerOutline"
                              size="sm"
                              onClick={() => setWithdrawTarget(app)}
                            >
                              Withdraw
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
          <div className="px-5 pb-4">
            <Pagination meta={meta} onPageChange={setPage} />
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(withdrawTarget)}
        onClose={() => setWithdrawTarget(null)}
        onConfirm={handleWithdraw}
        title="Withdraw application?"
        description="Your application status will change to withdrawn. You may re-apply later if the job remains open."
        confirmLabel="Withdraw"
        isLoading={withdrawing}
      />
    </div>
  );
}
