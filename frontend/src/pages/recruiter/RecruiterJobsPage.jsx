import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Plus, Search } from 'lucide-react';
import { jobsService } from '../../services/jobs.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { JOB_STATUS_OPTIONS } from '../../utils/constants';
import { formatDate, formatEmploymentType } from '../../utils/formatters';

export function RecruiterJobsPage({ heading = 'Organization Jobs' }) {
  const toast = useToast();
  const [jobs, setJobs] = useState([]);
  const [meta, setMeta] = useState({});
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await jobsService.listManage({
        page,
        limit: 10,
        keyword: appliedKeyword || undefined,
        status: statusFilter || undefined,
      });
      setJobs(result.items);
      setMeta(result.meta);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load jobs.'));
    } finally {
      setLoading(false);
    }
  }, [page, appliedKeyword, statusFilter]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadJobs();
    });
    return () => {
      active = false;
    };
  }, [loadJobs]);

  const handleSearch = (e) => {
    e.preventDefault();
    setAppliedKeyword(keyword.trim());
    setPage(1);
  };

  const handleStatusChange = async (job, nextStatus) => {
    try {
      await jobsService.updateStatus(job._id, nextStatus);
      toast.success(`Job status updated to "${nextStatus}".`);
      await loadJobs();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update job status.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await jobsService.remove(deleteTarget._id);
      toast.success('Job deleted.');
      setDeleteTarget(null);
      await loadJobs();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to delete job.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Requisitions"
        title={heading}
        description="Manage job postings strictly scoped to your organization."
        action={
          <Link to="/recruiter/jobs/create">
            <Button className="bg-[#3563F6] text-white hover:bg-[#2952DC]">
              <Plus className="h-4 w-4" />
              Create Job
            </Button>
          </Link>
        }
      />

      <form
        onSubmit={handleSearch}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="min-w-[200px] flex-1">
          <Input
            label="Search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Title, skill, or department"
          />
        </div>
        <div className="w-48">
          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            placeholder="All statuses"
            options={JOB_STATUS_OPTIONS}
          />
        </div>
        <Button type="submit" size="md">
          <Search className="h-4 w-4" />
          Filter
        </Button>
      </form>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadJobs} />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No jobs found"
          description="Create a new job posting or clear your active filters."
          action={
            <Link to="/recruiter/jobs/create">
              <Button size="sm">Create Job</Button>
            </Link>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Job Title</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <tr key={job._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/recruiter/jobs/${job._id}`}
                        className="font-medium text-slate-900 hover:text-blue-600"
                      >
                        {job.title}
                      </Link>
                      <p className="text-xs text-slate-500">{job.location}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {formatEmploymentType(job.employmentType)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={job.status} type="job" />
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                      {formatDate(job.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <Link to={`/recruiter/jobs/${job._id}/applications`}>
                          <Button variant="secondary" size="sm">Applicants</Button>
                        </Link>
                        <Link to={`/recruiter/jobs/${job._id}/edit`}>
                          <Button variant="ghost" size="sm">Edit</Button>
                        </Link>
                        {job.status === 'draft' && (
                          <Button
                            size="sm"
                            onClick={() => handleStatusChange(job, 'published')}
                          >
                            Publish
                          </Button>
                        )}
                        {job.status === 'published' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleStatusChange(job, 'closed')}
                          >
                            Close
                          </Button>
                        )}
                        <Button
                          variant="dangerOutline"
                          size="sm"
                          onClick={() => setDeleteTarget(job)}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 pb-4">
            <Pagination meta={meta} onPageChange={setPage} />
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete job?"
        description="Jobs with existing applications cannot be deleted and must be closed or archived instead."
        confirmLabel="Delete Job"
        isLoading={deleting}
      />
    </div>
  );
}
