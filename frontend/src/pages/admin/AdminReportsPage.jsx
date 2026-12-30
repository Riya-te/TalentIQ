import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Briefcase, CheckCircle2, Download, Users } from 'lucide-react';
import { reportsService } from '../../services/reports.service';
import { assessmentsService } from '../../services/assessments.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';

export function AdminReportsPage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setReport(await reportsService.getOrganizationReport());
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load organization reports.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  if (loading) return <ListSkeleton rows={5} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const s = report?.summary || {};
  const stats = [
    { label: 'Recruiters', value: s.totalRecruiters ?? 0, icon: Users },
    { label: 'Published / Total Jobs', value: `${s.publishedJobs ?? 0} / ${s.totalJobs ?? 0}`, icon: Briefcase },
    { label: 'Applications / Hired', value: `${s.totalApplications ?? 0} / ${s.hiredCount ?? 0}`, icon: CheckCircle2 },
    { label: 'Hire Rate', value: `${s.applicationToHireRate ?? 0}%`, icon: BarChart3 },
    { label: 'Assessments Done', value: `${s.assessmentsCompleted ?? 0} / ${s.assessmentsAssigned ?? 0}`, icon: CheckCircle2 },
    { label: 'Avg Assessment Score', value: `${s.averageAssessmentScore ?? 0}%`, icon: BarChart3 },
    { label: 'Interviews Done', value: `${s.interviewsCompleted ?? 0} / ${s.interviewsTotal ?? 0}`, icon: Users },
  ];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Organization Analytics"
        title="Hiring & Team Reports"
        description="Company-wide hiring funnel, recruiter productivity, assessment throughput, and interview metrics scoped strictly to your organization."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => assessmentsService.exportOrgAnalyticsCsv()}
          >
            <Download className="h-3.5 w-3.5" />
            Export Assessment CSV
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((st) => {
          const Icon = st.icon;
          return (
            <Card key={st.label}>
              <CardBody className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{st.label}</p>
                  <p className="mt-1 text-2xl font-bold text-[#0B1020] tabular-nums">{st.value}</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#3563F6]">
                  <Icon className="h-5 w-5" />
                </span>
              </CardBody>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader title="Recruiter Productivity" description="Jobs created, assessments assigned, and interviews scheduled by team member." />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Jobs Created</th>
                  <th className="px-4 py-3">Assessments Assigned</th>
                  <th className="px-4 py-3">Interviews Scheduled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(report?.recruiterProductivity || []).map((m) => (
                  <tr key={m.userId}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0B1020]">{m.fullName}</p>
                      <p className="text-[11px] text-slate-500">{m.email}</p>
                    </td>
                    <td className="px-4 py-3"><Badge tone={m.role === 'admin' ? 'green' : 'blue'}>{m.role}</Badge></td>
                    <td className="px-4 py-3 tabular-nums">{m.jobsCreated}</td>
                    <td className="px-4 py-3 tabular-nums">{m.assessmentsAssigned}</td>
                    <td className="px-4 py-3 tabular-nums">{m.interviewsScheduled}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Job Pipeline Performance" />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Job Title</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Applications</th>
                  <th className="px-4 py-3">Shortlisted / Interview</th>
                  <th className="px-4 py-3">Selected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(report?.jobStats || []).map((j) => (
                  <tr key={j.jobId}>
                    <td className="px-4 py-3 font-semibold text-[#0B1020]">{j.title}</td>
                    <td className="px-4 py-3"><Badge tone={j.status === 'published' ? 'green' : 'neutral'}>{j.status}</Badge></td>
                    <td className="px-4 py-3 tabular-nums">{j.applications}</td>
                    <td className="px-4 py-3 tabular-nums">{j.shortlisted}</td>
                    <td className="px-4 py-3 tabular-nums">{j.hired}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
