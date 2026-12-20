import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, Trash2, Users } from 'lucide-react';
import { jobsService } from '../../services/jobs.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ErrorState, Spinner } from '../../components/ui/Feedback';
import { JOB_STATUS_TRANSITIONS } from '../../utils/constants';
import {
  formatDate,
  formatEmploymentType,
  formatExperienceLevel,
  formatJobStatus,
  formatSalaryRange,
  formatWorkplaceType,
} from '../../utils/formatters';

export function RecruiterJobDetailPage() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [job, setJob] = useState(null);
  const [appCount, setAppCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [jobData, appsRes] = await Promise.all([
        jobsService.getById(jobId),
        jobsService.listApplications(jobId, { page: 1, limit: 1 }).catch(() => ({ meta: { total: 0 } })),
      ]);
      setJob(jobData);
      setAppCount(appsRes.meta?.total ?? 0);
    } catch (err) {
      setError(extractErrorMessage(err, 'Job not found.'));
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleTransition = async (nextStatus) => {
    setUpdatingStatus(true);
    try {
      const updated = await jobsService.updateStatus(jobId, nextStatus);
      setJob(updated);
      toast.success(`Job status updated to "${nextStatus}".`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to transition job status.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await jobsService.remove(jobId);
      toast.success('Job deleted.');
      navigate('/recruiter/jobs');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to delete job.'));
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <Spinner label="Loading job details..." />;
  if (error || !job) return <ErrorState message={error} onRetry={loadData} />;

  const nextStatuses = JOB_STATUS_TRANSITIONS[job.status] || [];

  return (
    <div className="space-y-6">
      <Link
        to="/recruiter/jobs"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to jobs
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{job.title}</h1>
            <StatusBadge status={job.status} type="job" />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {job.location} · {formatEmploymentType(job.employmentType)} · {formatWorkplaceType(job.workplaceType)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/recruiter/jobs/${jobId}/applications`}>
            <Button variant="secondary" size="sm">
              <Users className="h-4 w-4" />
              Applicants ({appCount})
            </Button>
          </Link>
          <Link to={`/recruiter/jobs/${jobId}/edit`}>
            <Button variant="secondary" size="sm">
              <Edit3 className="h-4 w-4" />
              Edit
            </Button>
          </Link>
          <Button variant="dangerOutline" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Workflow Status"
          description="Only allowed lifecycle transitions are shown."
        />
        <CardBody className="flex flex-wrap items-center gap-2">
          {nextStatuses.map((status) => (
            <Button
              key={status}
              variant={status === 'published' ? 'primary' : 'secondary'}
              size="sm"
              isLoading={updatingStatus}
              onClick={() => handleTransition(status)}
            >
              Set to {formatJobStatus(status)}
            </Button>
          ))}
          {job.status === 'published' && (
            <Link to={`/jobs/${jobId}`} className="ml-auto text-sm font-medium text-blue-600 hover:underline">
              View public listing
            </Link>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Job Details" />
        <CardBody className="space-y-5 text-sm text-slate-700">
          <div className="grid gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Experience</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {formatExperienceLevel(job.experienceLevel)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Compensation</p>
              <p className="mt-0.5 font-medium text-slate-900">{formatSalaryRange(job.salaryRange)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Openings</p>
              <p className="mt-0.5 font-medium text-slate-900 tabular-nums">{job.openings}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Deadline</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {job.applicationDeadline ? formatDate(job.applicationDeadline) : 'Open'}
              </p>
            </div>
          </div>

          <div className="whitespace-pre-line leading-6">{job.description}</div>

          {job.requiredSkills?.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Required Skills
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {job.requiredSkills.map((s) => (
                  <Badge key={s} tone="blue">{s}</Badge>
                ))}
              </div>
            </div>
          )}

          {job.preferredSkills?.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Preferred Skills
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {job.preferredSkills.map((s) => (
                  <Badge key={s} tone="neutral">{s}</Badge>
                ))}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete job?"
        description="Jobs with applications cannot be deleted. Close or archive instead."
        confirmLabel="Delete Job"
        isLoading={deleting}
      />
    </div>
  );
}
