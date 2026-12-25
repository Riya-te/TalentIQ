import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, CheckCircle2, Clock, FileEdit, Plus, Users } from 'lucide-react';
import { jobsService } from '../../services/jobs.service';
import { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton, StatCard } from '../../components/ui/Feedback';
import { formatDate } from '../../utils/formatters';

export function RecruiterDashboard() {
  const { organization } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [recentApps, setRecentApps] = useState([]);
  const [appStats, setAppStats] = useState({ total: 0, awaiting: 0, shortlisted: 0 });
  const [partialError, setPartialError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    setPartialError('');
    try {
      const jobsRes = await jobsService.listManage({ page: 1, limit: 100 });
      setJobs(jobsRes.items);
      setTotalJobs(jobsRes.meta.total ?? jobsRes.items.length);

      const targetJobs = jobsRes.items.slice(0, 10);
      const settledResults = await Promise.allSettled(
        targetJobs.map((job) =>
          jobsService
            .listApplications(job._id, { page: 1, limit: 50 })
            .then((res) => ({
              job,
              items: res.items,
              total: res.meta.total ?? res.items.length,
            }))
        )
      );

      let total = 0;
      let awaiting = 0;
      let shortlisted = 0;
      let failedCount = 0;
      const merged = [];

      for (const result of settledResults) {
        if (result.status !== 'fulfilled') {
          failedCount += 1;
          continue;
        }
        const entry = result.value;
        total += entry.total;
        for (const app of entry.items) {
          if (app.status === 'submitted' || app.status === 'under_review') awaiting += 1;
          if (app.status === 'shortlisted' || app.status === 'interview') shortlisted += 1;
          merged.push({ ...app, _jobTitle: entry.job.title });
        }
      }

      if (failedCount > 0) {
        setPartialError(
          `Applicant counts could not be loaded for ${failedCount} job${failedCount === 1 ? '' : 's'}. Showing available data.`
        );
      }

      merged.sort((a, b) => new Date(b.appliedAt) - new Date(a.appliedAt));
      setAppStats({ total, awaiting, shortlisted });
      setRecentApps(merged.slice(0, 6));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load recruiter overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadOverview();
    });
    return () => {
      active = false;
    };
  }, [loadOverview]);

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={loadOverview} />;

  const publishedCount = jobs.filter((j) => j.status === 'published').length;
  const draftCount = jobs.filter((j) => j.status === 'draft').length;

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Hiring Command Center"
        title={organization?.name || 'Recruiter Overview'}
        description="Live job requisitions and applicant activity computed strictly from your organization’s records."
        action={
          <Link to="/recruiter/jobs/create">
            <Button className="bg-[#3563F6] text-white shadow-[0_10px_28px_-10px_rgba(53,99,246,0.85)] hover:bg-[#2952DC]">
              <Plus className="h-4 w-4" />
              Create Job
            </Button>
          </Link>
        }
      >
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard dark label="Total Jobs" value={totalJobs} icon={Briefcase} tone="slate" />
          <StatCard dark label="Published" value={publishedCount} icon={CheckCircle2} tone="green" />
          <StatCard dark label="Drafts" value={draftCount} icon={FileEdit} tone="amber" />
          <StatCard
            dark
            label="Applicants"
            value={appStats.total}
            helper={jobs.length > 10 ? 'Latest 10 jobs' : undefined}
            icon={Users}
            tone="blue"
          />
          <StatCard dark label="Pending Review" value={appStats.awaiting} icon={Clock} tone="amber" />
          <StatCard dark label="Shortlisted" value={appStats.shortlisted} icon={CheckCircle2} tone="green" />
        </div>
      </PageBanner>

      {partialError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
          {partialError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
          <CardHeader
            title="Recent Applications"
            action={
              <Link
                to="/recruiter/jobs"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#3563F6] hover:underline"
              >
                Manage Jobs
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardBody>
            {recentApps.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No applications received yet"
                description="Publish a job listing to start receiving candidate applications."
              />
            ) : (
              <div className="space-y-2">
                {recentApps.map((app) => {
                  const cand =
                    app.candidateId && typeof app.candidateId === 'object'
                      ? app.candidateId
                      : null;
                  return (
                    <Link
                      key={app._id}
                      to={`/recruiter/applications/${app._id}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F5F7FC]/60 px-4 py-3 transition hover:border-blue-200 hover:bg-white"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0B1020]">
                          {cand?.fullName || 'Candidate'}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {app._jobTitle} · {formatDate(app.appliedAt)}
                        </p>
                      </div>
                      <StatusBadge status={app.status} type="application" />
                    </Link>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>

        <Card className="shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
          <CardHeader
            title="Recent Jobs"
            action={
              <Link
                to="/recruiter/jobs"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#3563F6] hover:underline"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardBody>
            {jobs.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No jobs created yet"
                description="Create your first job posting to begin hiring."
                action={
                  <Link to="/recruiter/jobs/create">
                    <Button size="sm" className="bg-[#3563F6] text-white hover:bg-[#2952DC]">
                      Create Job
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2">
                {jobs.slice(0, 6).map((job) => (
                  <Link
                    key={job._id}
                    to={`/recruiter/jobs/${job._id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F5F7FC]/60 px-4 py-3 transition hover:border-blue-200 hover:bg-white"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0B1020]">{job.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {job.location} · Created {formatDate(job.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={job.status} type="job" />
                  </Link>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
