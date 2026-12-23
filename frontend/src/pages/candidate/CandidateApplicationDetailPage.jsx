import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileText } from 'lucide-react';
import { applicationsService } from '../../services/applications.service';
import { resumesService } from '../../services/resumes.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ErrorState, Spinner } from '../../components/ui/Feedback';
import { WITHDRAWABLE_STATUSES } from '../../utils/constants';
import { formatApplicationStatus, formatDateTime, formatFileSize } from '../../utils/formatters';

export function CandidateApplicationDetailPage() {
  const { applicationId } = useParams();
  const toast = useToast();
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await applicationsService.getById(applicationId);
      setApplication(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Application not found.'));
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadDetail();
    });
    return () => {
      active = false;
    };
  }, [loadDetail]);

  const handleWithdraw = async () => {
    setWithdrawing(true);
    try {
      const updated = await applicationsService.withdraw(applicationId);
      setApplication((prev) => ({ ...prev, ...updated }));
      setWithdrawOpen(false);
      toast.success('Application withdrawn.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to withdraw application.'));
    } finally {
      setWithdrawing(false);
    }
  };

  const handleDownloadResume = async () => {
    const resume = application?.resumeId;
    if (!resume?._id) return;
    try {
      await resumesService.download(resume._id, resume.originalFilename);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to download resume.'));
    }
  };

  if (loading) return <Spinner label="Loading application..." />;
  if (error || !application) return <ErrorState message={error} onRetry={loadDetail} />;

  const job = application.jobId && typeof application.jobId === 'object' ? application.jobId : null;
  const org =
    application.organizationId && typeof application.organizationId === 'object'
      ? application.organizationId
      : null;
  const resume =
    application.resumeId && typeof application.resumeId === 'object' ? application.resumeId : null;
  const canWithdraw = WITHDRAWABLE_STATUSES.includes(application.status);

  return (
    <div className="space-y-6">
      <Link
        to="/candidate/applications"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to applications
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {job?.title || 'Job Application'}
            </h1>
            <StatusBadge status={application.status} type="application" />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {org?.name ? <span className="font-medium text-slate-700">{org.name} · </span> : null}
            Applied {formatDateTime(application.appliedAt)}
            {job?.location ? ` · ${job.location}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {job?._id && (
            <Link to={`/jobs/${job._id}`}>
              <Button variant="secondary" size="sm">View Job</Button>
            </Link>
          )}
          {canWithdraw && (
            <Button variant="dangerOutline" size="sm" onClick={() => setWithdrawOpen(true)}>
              Withdraw Application
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Cover Letter" />
            <CardBody>
              {application.coverLetter ? (
                <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
                  {application.coverLetter}
                </p>
              ) : (
                <p className="text-sm text-slate-500">No cover letter was submitted.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Attached Resume" />
            <CardBody>
              {resume ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">{resume.originalFilename}</p>
                      <p className="text-xs text-slate-500">{formatFileSize(resume.fileSize)}</p>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={handleDownloadResume}>
                    <Download className="h-4 w-4" />
                    Download
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No resume attached to this application.</p>
              )}
            </CardBody>
          </Card>
        </div>

        <Card>
          <CardHeader title="Status History" />
          <CardBody>
            <ol className="space-y-4">
              {(application.statusHistory || []).map((entry, idx) => (
                <li key={idx} className="relative border-l-2 border-slate-200 pl-4">
                  <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-blue-600" />
                  <p className="text-sm font-medium text-slate-900">
                    {formatApplicationStatus(entry.newStatus)}
                  </p>
                  {entry.note && <p className="mt-0.5 text-xs text-slate-600">{entry.note}</p>}
                  <p className="mt-1 text-xs text-slate-400 tabular-nums">
                    {formatDateTime(entry.changedAt)}
                  </p>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        onConfirm={handleWithdraw}
        title="Withdraw application?"
        description="Your status will update to withdrawn."
        confirmLabel="Withdraw"
        isLoading={withdrawing}
      />
    </div>
  );
}
