import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { jobsService } from '../../services/jobs.service';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { JobForm } from '../../components/jobs/JobForm';
import { ErrorState, Spinner } from '../../components/ui/Feedback';

export function RecruiterJobFormPage({ mode = 'create' }) {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = mode === 'edit';

  const [initialJob, setInitialJob] = useState(null);
  const [loading, setLoading] = useState(isEdit);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const loadJob = useCallback(async () => {
    if (!isEdit) return;
    setLoading(true);
    setError('');
    try {
      const data = await jobsService.getById(jobId);
      setInitialJob(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Job not found.'));
    } finally {
      setLoading(false);
    }
  }, [isEdit, jobId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadJob();
    });
    return () => {
      active = false;
    };
  }, [loadJob]);

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    setFieldErrors({});
    try {
      const job = isEdit
        ? await jobsService.update(jobId, payload)
        : await jobsService.create(payload);
      toast.success(isEdit ? 'Job updated successfully.' : 'Job created as draft.');
      navigate(`/recruiter/jobs/${job._id}`);
    } catch (err) {
      setFieldErrors(extractFieldErrors(err));
      toast.error(extractErrorMessage(err, 'Unable to save job.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Spinner label="Loading job..." />;
  if (error) return <ErrorState message={error} onRetry={loadJob} />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to={isEdit ? `/recruiter/jobs/${jobId}` : '/recruiter/jobs'}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Link>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {isEdit ? 'Edit Job' : 'Create Job Posting'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {isEdit
            ? 'Update job details for your organization.'
            : 'New jobs start in draft status until you publish them.'}
        </p>
      </div>

      <JobForm
        initialValues={initialJob}
        onSubmit={handleSubmit}
        submitLabel={isEdit ? 'Save Changes' : 'Create Draft Job'}
        isSubmitting={submitting}
        fieldErrors={fieldErrors}
        onCancel={() => navigate(isEdit ? `/recruiter/jobs/${jobId}` : '/recruiter/jobs')}
      />
    </div>
  );
}
