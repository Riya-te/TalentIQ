import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, Building2, MailPlus, Users } from 'lucide-react';
import { organizationsService } from '../../services/organizations.service';
import { jobsService } from '../../services/jobs.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { ErrorState, ListSkeleton, StatCard } from '../../components/ui/Feedback';
import { formatDate } from '../../utils/formatters';

export function AdminDashboard() {
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [jobsMeta, setJobsMeta] = useState({});
  const [recentJobs, setRecentJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [orgData, membersData, invData, jobsData] = await Promise.all([
        organizationsService.get(),
        organizationsService.listMembers(),
        organizationsService.listInvitations(),
        jobsService.listManage({ page: 1, limit: 5 }),
      ]);
      setOrg(orgData);
      setMembers(membersData);
      setInvitations(invData);
      setRecentJobs(jobsData.items);
      setJobsMeta(jobsData.meta);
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
        eyebrow="Organization Administration"
        title={org?.name || 'Admin Console'}
        description="Control workspace details, recruiter invitations, member permissions, and job oversight."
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
