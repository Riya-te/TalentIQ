import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, Briefcase, Building2, MailPlus, Users } from 'lucide-react';
import { organizationsService } from '../../services/organizations.service';
import { jobsService } from '../../services/jobs.service';
import { assessmentsService } from '../../services/assessments.service';
import { recruiterIntelligenceService } from '../../services/recruiterIntelligence.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { ErrorState, ListSkeleton, StatCard } from '../../components/ui/Feedback';
import { formatDate, formatDateTime } from '../../utils/formatters';

export function AdminDashboard() {
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [jobsMeta, setJobsMeta] = useState({});
  const [recentJobs, setRecentJobs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [assessmentSummary, setAssessmentSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [orgData, membersData, invData, jobsData, analyticsData, assessData] = await Promise.all([
        organizationsService.get(),
        organizationsService.listMembers(),
        organizationsService.listInvitations(),
        jobsService.listManage({ page: 1, limit: 5 }),
        recruiterIntelligenceService.getAnalytics().catch(() => null),
        assessmentsService.getOrgAnalytics().catch(() => null),
      ]);
      setOrg(orgData);
      setMembers(membersData);
      setInvitations(invData);
      setRecentJobs(jobsData.items);
      setJobsMeta(jobsData.meta);
      setAnalytics(analyticsData);
      setAssessmentSummary(assessData);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load admin dashboard.'));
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

  const activeMembers = members.filter((m) => m.status === 'active').length;
  const pendingInvites = invitations.filter((i) => i.status === 'pending').length;

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Organization Admin Console · Single Company"
        title={org?.name || 'Organization Admin'}
        description={`Company-scoped workspace administration, member permissions, recruiter invitations, and team hiring overview.${org?.verificationStatus ? ` Verification: ${org.verificationStatus}.` : ''}`}
        action={
          <Link to="/admin/invitations">
            <Button className="bg-[#3563F6] text-white shadow-[0_10px_28px_-10px_rgba(53,99,246,0.85)] hover:bg-[#2952DC]">
              <MailPlus className="h-4 w-4" />
              Invite Recruiter
            </Button>
          </Link>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            dark
            label="Organization Status"
            value={org?.status ? org.status.charAt(0).toUpperCase() + org.status.slice(1) : '—'}
            icon={Building2}
            tone="green"
          />
          <StatCard
            dark
            label="Team Members"
            value={members.length}
            helper={`${activeMembers} active`}
            icon={Users}
            tone="blue"
          />
          <StatCard
            dark
            label="Pending Invitations"
            value={pendingInvites}
            helper={`${invitations.length} total issued`}
            icon={MailPlus}
            tone="amber"
          />
          <StatCard
            dark
            label="Organization Jobs"
            value={jobsMeta.total ?? recentJobs.length}
            icon={Briefcase}
            tone="slate"
          />
        </div>
      </PageBanner>

      {analytics && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
            <CardHeader
              title={
                <span className="inline-flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#3563F6]" />
                  Organization Recruitment Progress
                </span>
              }
              description="Aggregated counts across your organization’s jobs (private recruiter notes excluded)."
              action={
                <Link
                  to="/admin/hiring-oversight"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#3563F6] hover:underline"
                >
                  Hiring Oversight <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            <CardBody className="space-y-3">
              {[
                { label: 'Applied', count: analytics.applications?.byStatus?.applied ?? 0, color: 'bg-slate-400' },
                { label: 'Under Review', count: analytics.applications?.byStatus?.underReview ?? 0, color: 'bg-sky-500' },
                { label: 'Shortlisted', count: analytics.applications?.byStatus?.shortlisted ?? 0, color: 'bg-[#3563F6]' },
                { label: 'Interview', count: analytics.applications?.byStatus?.interview ?? 0, color: 'bg-amber-500' },
                { label: 'Selected', count: analytics.applications?.byStatus?.selected ?? 0, color: 'bg-emerald-500' },
                { label: 'Rejected', count: analytics.applications?.byStatus?.rejected ?? 0, color: 'bg-rose-400' },
              ].map((stage) => {
                const total = analytics.applications?.total || 0;
                const pct = total > 0 ? Math.round((stage.count / total) * 100) : 0;
                return (
                  <div key={stage.label}>
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>{stage.label}</span>
                      <span className="tabular-nums">
                        {stage.count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${stage.color}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardBody>
          </Card>

          <Card className="shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
            <CardHeader
              title="Recent Application Activity"
              description="Latest status updates inside your organization."
            />
            <CardBody className="space-y-2">
              {(analytics.recentActivity || []).length === 0 ? (
                <p className="text-sm text-slate-500">No application activity recorded yet.</p>
              ) : (
                analytics.recentActivity.slice(0, 6).map((act) => (
                  <Link
                    key={act.applicationId}
                    to={`/recruiter/jobs/${act.jobId}/applications`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F5F7FC]/60 px-4 py-2.5 transition hover:border-blue-200 hover:bg-white"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0B1020]">
                        {act.jobTitle}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Updated {formatDateTime(act.updatedAt || act.appliedAt)}
                      </p>
                    </div>
                    <StatusBadge status={act.status} type="application" />
                  </Link>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {assessmentSummary && (
        <Card className="shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
          <CardHeader
            title="Recruiter Assessment Oversight"
            description="Read-only summary of company hiring assessments operated by your recruiters."
            action={
              <Link
                to="/admin/hiring-oversight"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#3563F6] hover:underline"
              >
                View Oversight <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardBody className="grid gap-4 sm:grid-cols-4">
            {[
              { label: 'Total Assessments', value: assessmentSummary.totalAssessments ?? 0 },
              { label: 'Assignments Done', value: `${assessmentSummary.completedAttempts ?? 0} / ${assessmentSummary.totalAssignments ?? 0}` },
              { label: 'Average Score', value: `${assessmentSummary.averageScore ?? 0}%` },
              { label: 'Pass Rate', value: `${assessmentSummary.passRate ?? 0}%` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-slate-100 bg-[#F5F7FC]/70 p-3.5">
                <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
                <p className="mt-1 text-xl font-bold text-[#0B1020] tabular-nums">{item.value}</p>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
          <CardHeader
            title="Team Members"
            action={
              <Link
                to="/admin/members"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#3563F6] hover:underline"
              >
                Manage <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardBody className="space-y-2">
            {members.slice(0, 5).map((member) => (
              <div
                key={member._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F5F7FC]/60 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0B1020]">{member.fullName}</p>
                  <p className="truncate text-xs text-slate-500">
                    {member.email} · <span className="capitalize">{member.role}</span>
                  </p>
                </div>
                <StatusBadge status={member.status} type="user" />
              </div>
            ))}
          </CardBody>
        </Card>

        <Card className="shadow-[0_10px_30px_-20px_rgba(11,16,32,0.2)]">
          <CardHeader
            title="Recent Jobs"
            action={
              <Link
                to="/admin/jobs"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#3563F6] hover:underline"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardBody className="space-y-2">
            {recentJobs.length === 0 ? (
              <p className="text-sm text-slate-500">No jobs created yet.</p>
            ) : (
              recentJobs.map((job) => (
                <Link
                  key={job._id}
                  to={`/recruiter/jobs/${job._id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F5F7FC]/60 px-4 py-3 transition hover:border-blue-200 hover:bg-white"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0B1020]">{job.title}</p>
                    <p className="text-xs text-slate-500">Created {formatDate(job.createdAt)}</p>
                  </div>
                  <StatusBadge status={job.status} type="job" />
                </Link>
              ))
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
