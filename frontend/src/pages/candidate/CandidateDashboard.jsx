import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, CheckCircle2, FileText, Search, UserCheck } from 'lucide-react';
import { candidatesService } from '../../services/candidates.service';
import { applicationsService } from '../../services/applications.service';
import { resumesService } from '../../services/resumes.service';
import { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedProgressRing, PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton, StatCard } from '../../components/ui/Feedback';
import { formatApplicationStatus, formatDate } from '../../utils/formatters';

export function CandidateDashboard() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [resume, setResume] = useState(null);
  const [applications, setApplications] = useState([]);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prof, apps, res] = await Promise.all([
        candidatesService.getMyProfile(),
        applicationsService.listMine({ page: 1, limit: 100 }),
        resumesService.getMine().catch((err) => {
          if (err.response?.status === 404) return null;
          throw err;
        }),
      ]);
      setProfile(prof);
      setApplications(apps.items);
      setMeta(apps.meta);
      setResume(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  const statusCounts = applications.reduce((acc, app) => {
    acc[app.status] = (acc[app.status] || 0) + 1;
    return acc;
  }, {});

  const recentApps = applications.slice(0, 5);
  const completion = profile?.profileCompletionPercentage ?? 0;

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Candidate Workspace"
        title={`Welcome back, ${user?.fullName}`}
        description="Track your profile readiness, verified resume status, and live applications across organizations."
        action={
          <Link to="/candidate/jobs">
            <Button className="bg-[#3563F6] text-white shadow-[0_10px_28px_-10px_rgba(53,99,246,0.85)] hover:bg-[#2952DC]">
              <Search className="h-4 w-4" />
              Find Jobs
            </Button>
          </Link>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            dark
            label="Profile Completion"
            value={completion}
            helper={completion < 100 ? 'Complete remaining sections (%)' : 'All key sections filled (%)'}
            icon={UserCheck}
            tone="blue"
          />
          <StatCard
            dark
            label="Resume Status"
            value={resume ? 'Ready' : 'Missing'}
            helper={resume ? resume.originalFilename : 'Upload PDF or DOCX'}
            icon={FileText}
            tone={resume ? 'green' : 'amber'}
          />
          <StatCard
            dark
            label="Total Applications"
            value={meta.total ?? applications.length}
            helper="Across all organizations"
            icon={Briefcase}
            tone="slate"
          />
          <StatCard
            dark
            label="Shortlisted / Interview"
            value={(statusCounts.shortlisted || 0) + (statusCounts.interview || 0)}
            helper={`${statusCounts.hired || 0} hired`}
            icon={CheckCircle2}
            tone="green"
          />
        </div>
      </PageBanner>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
          <CardHeader
            title="Recent Applications"
            description="Latest submissions across published roles."
            action={
              <Link
                to="/candidate/applications"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#3563F6] hover:underline"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardBody>
            {recentApps.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No applications yet"
                description="Browse published roles and submit your first application."
                action={
                  <Link to="/candidate/jobs">
                    <Button size="sm" className="bg-[#3563F6] text-white hover:bg-[#2952DC]">
                      Browse Jobs
                    </Button>
                  </Link>
                }
              />
            ) : (
              <ol className="space-y-2">
                {recentApps.map((app) => {
                  const job = app.jobId && typeof app.jobId === 'object' ? app.jobId : null;
                  return (
                    <li key={app._id}>
                      <Link
                        to={`/candidate/applications/${app._id}`}
                        className="group flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F5F7FC]/60 px-4 py-3.5 transition-all hover:border-blue-200 hover:bg-white hover:shadow-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#0B1020] group-hover:text-[#3563F6]">
                            {job?.title || 'Job Listing'}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {job?.location ? `${job.location} · ` : ''}Applied {formatDate(app.appliedAt)}
                          </p>
                        </div>
                        <StatusBadge status={app.status} type="application" />
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardBody>
        </Card>

        <Card className="shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
          <CardHeader title="Profile Readiness" description="Live score from backend profile rules." />
          <CardBody className="flex flex-col items-center">
            <AnimatedProgressRing value={completion} size={132} strokeWidth={10} label="Complete" />

            <div className="mt-6 w-full space-y-2.5 border-t border-slate-100 pt-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Status Breakdown
              </p>
              {applications.length === 0 ? (
                <p className="text-xs text-slate-500">No application statuses yet.</p>
              ) : (
                <ul className="space-y-2">
                  {Object.entries(statusCounts).map(([status, count]) => (
                    <li key={status} className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">{formatApplicationStatus(status)}</span>
                      <span className="rounded-md bg-[#EEF3FF] px-2 py-0.5 font-semibold text-[#3563F6] tabular-nums">
                        {count}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-5 flex w-full gap-2">
              <Link to="/candidate/profile" className="flex-1">
                <Button variant="secondary" size="sm" className="w-full">
                  Edit Profile
                </Button>
              </Link>
              <Link to="/candidate/resume" className="flex-1">
                <Button size="sm" className="w-full bg-[#3563F6] text-white hover:bg-[#2952DC]">
                  {resume ? 'Resume' : 'Upload'}
                </Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
