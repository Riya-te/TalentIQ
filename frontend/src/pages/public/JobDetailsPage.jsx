import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Users,
} from 'lucide-react';
import { jobsService } from '../../services/jobs.service';
import { applicationsService } from '../../services/applications.service';
import { resumesService } from '../../services/resumes.service';
import { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Textarea } from '../../components/ui/Textarea';
import { ErrorState, Spinner } from '../../components/ui/Feedback';
import {
  formatDate,
  formatEmploymentType,
  formatExperienceLevel,
  formatSalaryRange,
  formatWorkplaceType,
} from '../../utils/formatters';

export function JobDetailsPage() {
  const { jobId } = useParams();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [job, setJob] = useState(null);
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [currentResume, setCurrentResume] = useState(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [applying, setApplying] = useState(false);
  const [appliedApp, setAppliedApp] = useState(null);

  const loadJob = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await jobsService.getPublicById(jobId);
      setJob(data);
      setDeadlinePassed(
        Boolean(data?.applicationDeadline && new Date(data.applicationDeadline).getTime() < Date.now())
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Published job not found.'));
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadJob();
    });
    return () => {
      active = false;
    };
  }, [loadJob]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'candidate') {
      resumesService
        .getMine()
        .then(setCurrentResume)
        .catch(() => setCurrentResume(null));
    }
  }, [isAuthenticated, user?.role]);

  const handleApply = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: `/jobs/${jobId}` } } });
      return;
    }
    setApplying(true);
    try {
      const payload = { jobId };
      if (coverLetter.trim()) payload.coverLetter = coverLetter.trim();
      if (currentResume?._id) payload.resumeId = currentResume._id;
      const application = await applicationsService.apply(payload);
      setAppliedApp(application);
      toast.success('Application submitted successfully.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to submit application.'));
    } finally {
      setApplying(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <Spinner label="Loading job details..." />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState
          title="Job unavailable"
          message={error || 'This job may be unpublished, closed, or archived.'}
          onRetry={loadJob}
        />
        <div className="mt-6 text-center">
          <Link to="/jobs">
            <Button variant="secondary">Back to Jobs</Button>
          </Link>
        </div>
      </div>
    );
  }

  const org = job.organizationId && typeof job.organizationId === 'object' ? job.organizationId : null;

  return (
    <div>
      <section className="surface-midnight relative overflow-hidden py-12 text-white">
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Link
            to="/jobs"
            className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to jobs
          </Link>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-white">{job.title}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-300">
                {org?.name && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-white">
                    <Building2 className="h-4 w-4 text-[#A7A5FF]" />
                    {org.name}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  {job.location}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-slate-400" />
                  {formatEmploymentType(job.employmentType)}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-[#DDEAFF]">
                {formatWorkplaceType(job.workplaceType)}
              </span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
                {formatExperienceLevel(job.experienceLevel)}
              </span>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/12 bg-white/[0.06] px-4 py-3 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Compensation</p>
              <p className="mt-1 text-sm font-semibold text-white">{formatSalaryRange(job.salaryRange)}</p>
            </div>
            <div className="rounded-xl border border-white/12 bg-white/[0.06] px-4 py-3 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Experience</p>
              <p className="mt-1 text-sm font-semibold text-white tabular-nums">
                {job.maximumExperience != null
                  ? `${job.minimumExperience}–${job.maximumExperience} years`
                  : `${job.minimumExperience}+ years`}
              </p>
            </div>
            <div className="rounded-xl border border-white/12 bg-white/[0.06] px-4 py-3 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Openings</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-white tabular-nums">
                <Users className="h-4 w-4 text-[#A7A5FF]" />
                {job.openings}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Card>
            <CardHeader title="About this Role" />
            <CardBody className="space-y-6 text-sm leading-6 text-slate-700">
              <div className="whitespace-pre-line">{job.description}</div>

              {job.responsibilities?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[#0B1020]">Responsibilities</h3>
                  <ul className="list-disc space-y-1.5 pl-5">
                    {job.responsibilities.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {job.requirements?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[#0B1020]">Requirements</h3>
                  <ul className="list-disc space-y-1.5 pl-5">
                    {job.requirements.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {job.requiredSkills?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[#0B1020]">Required Skills</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {job.requiredSkills.map((skill) => (
                      <Badge key={skill} tone="blue">{skill}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {job.preferredSkills?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[#0B1020]">Preferred Skills</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {job.preferredSkills.map((skill) => (
                      <Badge key={skill} tone="neutral">{skill}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardBody>
          </Card>

          <div className="space-y-5">
            <Card className="shadow-[0_14px_40px_-22px_rgba(11,16,32,0.28)]">
              <CardHeader
                title="Apply for this Role"
                description={
                  job.applicationDeadline ? (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Deadline: {formatDate(job.applicationDeadline)}
                    </span>
                  ) : (
                    `Posted ${formatDate(job.publishedAt || job.createdAt)}`
                  )
                }
              />
              <CardBody>
                {appliedApp ? (
                  <div className="space-y-3 text-sm">
                    <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-800">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-semibold">Application submitted</p>
                        <p className="mt-0.5 text-xs text-emerald-700">
                          Track updates and status history from your dashboard.
                        </p>
                      </div>
                    </div>
                    <Link to={`/candidate/applications/${appliedApp._id}`} className="block">
                      <Button variant="secondary" className="w-full">
                        View Application
                      </Button>
                    </Link>
                  </div>
                ) : deadlinePassed ? (
                  <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                    The application deadline for this role has passed.
                  </p>
                ) : isAuthenticated && user?.role !== 'candidate' ? (
                  <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                    You are signed in as <span className="font-medium capitalize">{user?.role}</span>.
                    Only candidate accounts can submit job applications.
                  </p>
                ) : !isAuthenticated ? (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-600">
                      Sign in with a candidate account to submit your application and track status.
                    </p>
                    <Link to="/login" state={{ from: { pathname: `/jobs/${jobId}` } }} className="block">
                      <Button className="w-full bg-[#3563F6] text-white hover:bg-[#2952DC]">
                        Sign in to Apply
                      </Button>
                    </Link>
                    <Link to="/register/candidate" className="block">
                      <Button variant="secondary" className="w-full">
                        Create Candidate Account
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <form onSubmit={handleApply} className="space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] p-3.5 text-xs">
                      <p className="font-semibold text-slate-700">Attached Resume</p>
                      {currentResume ? (
                        <p className="mt-1 truncate text-slate-600">{currentResume.originalFilename}</p>
                      ) : (
                        <p className="mt-1 text-slate-500">
                          No resume uploaded yet.{' '}
                          <Link to="/candidate/resume" className="font-medium text-[#3563F6] hover:underline">
                            Upload one
                          </Link>{' '}
                          or apply with your profile.
                        </p>
                      )}
                    </div>

                    <Textarea
                      label="Cover Letter (optional)"
                      name="coverLetter"
                      rows={5}
                      value={coverLetter}
                      onChange={(e) => setCoverLetter(e.target.value)}
                      placeholder="Share why you are a strong fit for this role."
                    />

                    <Button type="submit" className="w-full bg-[#3563F6] text-white hover:bg-[#2952DC]" isLoading={applying}>
                      Submit Application
                    </Button>
                  </form>
                )}
              </CardBody>
            </Card>

            {org && (
              <Card>
                <CardHeader title="About the Organization" />
                <CardBody className="space-y-2 text-sm">
                  <p className="font-semibold text-[#0B1020]">{org.name}</p>
                  {org.industry && <p className="text-slate-600">{org.industry}</p>}
                  {org.website && (
                    <a
                      href={org.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#3563F6] hover:underline"
                    >
                      Visit website
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </CardBody>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
