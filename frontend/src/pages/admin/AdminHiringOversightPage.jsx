import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, ClipboardCheck, Download, ShieldCheck, Users } from 'lucide-react';
import { assessmentsService } from '../../services/assessments.service';
import { organizationsService } from '../../services/organizations.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { getSubjectLabel } from '../../utils/assessmentCatalog';
import { formatDateTime } from '../../utils/formatters';

export function AdminHiringOversightPage() {
  const toast = useToast();
  const [assessments, setAssessments] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [orgReport, setOrgReport] = useState(null);
  const [requireApproval, setRequireApproval] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [publishingId, setPublishingId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [aList, aStats, report, billing] = await Promise.all([
        assessmentsService.listOrgAssessments(),
        assessmentsService.getOrgAnalytics(),
        organizationsService.getReports(),
        organizationsService.getBilling().catch(() => null),
      ]);
      setAssessments(aList);
      setAnalytics(aStats);
      setOrgReport(report);
      setRequireApproval(Boolean(billing?.policies?.requireOrgAdminPublishApproval));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load hiring oversight data.'));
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

  const handleApprovePublish = async (assessment) => {
    setPublishingId(assessment._id);
    try {
      await assessmentsService.updateOrgAssessment(assessment._id, { status: 'published' });
      toast.success(`Approved and published "${assessment.title}".`);
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to approve assessment for publication.'));
    } finally {
      setPublishingId('');
    }
  };

  if (loading) return <ListSkeleton rows={5} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const kpis = [
    { label: 'Recruiter Assessments', value: analytics?.totalAssessments ?? assessments.length, helper: `${analytics?.publishedAssessments ?? 0} published`, icon: ClipboardCheck },
    { label: 'Assignments Completed', value: `${analytics?.completedAttempts ?? 0} / ${analytics?.totalAssignments ?? 0}`, icon: CheckCircle2 },
    { label: 'Average Score', value: `${analytics?.averageScore ?? 0}%`, helper: `Pass rate ${analytics?.passRate ?? 0}%`, icon: BarChart3 },
    { label: 'Active Recruiters', value: orgReport?.summary?.totalRecruiters ?? 0, helper: `${orgReport?.summary?.interviewsTotal ?? 0} interviews tracked`, icon: Users },
  ];

  const completionRate =
    (analytics?.totalAssignments ?? 0) > 0
      ? Math.round(((analytics?.completedAttempts ?? 0) / analytics.totalAssignments) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Read-Only Organization Oversight"
        title="Hiring & Assessment Oversight"
        description="Monitor recruiter-created assessments, completion rates, candidate score summaries, and recruiter activity across your organization. Question authoring and candidate assignments remain exclusively in the Recruiter workspace."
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
      >
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone={requireApproval ? 'amber' : 'green'}>
            {requireApproval
              ? 'Publish Policy: Org Admin Approval Required'
              : 'Publish Policy: Authorized Recruiters Publish Independently'}
          </Badge>
          <Badge tone="blue">Super Admin Approval Not Required</Badge>
        </div>
      </PageBanner>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label}>
              <CardBody className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-500">{k.label}</p>
                  <p className="mt-1 text-2xl font-bold text-[#0B1020] tabular-nums">{k.value}</p>
                  {k.helper && <p className="mt-0.5 text-[11px] text-slate-500">{k.helper}</p>}
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#3563F6]">
                  <Icon className="h-5 w-5" />
                </span>
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* Privacy & governance notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-[#EEF3FF]/60 px-4 py-3 text-xs text-slate-700">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#3563F6]" />
        <p>
          <strong>Strict privacy boundary:</strong> This oversight view never exposes correct answer keys, raw question banks, private recruiter notes, or internal interview feedback.
          Overall assessment completion rate: <strong className="tabular-nums">{completionRate}%</strong>.
        </p>
      </div>

      {/* Assessments created by recruiters (read-only + optional draft approval) */}
      <Card>
        <CardHeader
          title="Recruiter-Created Organization Assessments"
          description={
            requireApproval
              ? 'Approval policy is enabled — drafts created by recruiters can be approved for publication here.'
              : 'Read-only inventory of company hiring assessments managed by your recruiters.'
          }
        />
        <CardBody className="p-0">
          {assessments.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={ClipboardCheck}
                title="No organization assessments yet"
                description="Recruiters with assessment permissions can build and manage company hiring assessments from the Recruiter workspace."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Assessment</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Created By Role</th>
                    <th className="px-4 py-3">Questions</th>
                    <th className="px-4 py-3">Pass %</th>
                    <th className="px-4 py-3">Status</th>
                    {requireApproval && <th className="px-4 py-3">Approval</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assessments.map((a) => (
                    <tr key={a._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-[#0B1020]">{a.title}</td>
                      <td className="px-4 py-3">{getSubjectLabel(a.subject)}</td>
                      <td className="px-4 py-3 capitalize text-slate-600">{a.createdByRole || 'recruiter'}</td>
                      <td className="px-4 py-3 tabular-nums">{a.questionIds?.length || 0} / {a.totalQuestions}</td>
                      <td className="px-4 py-3 tabular-nums">{a.passingPercentage}%</td>
                      <td className="px-4 py-3">
                        <Badge tone={a.status === 'published' ? 'green' : a.status === 'draft' ? 'amber' : 'neutral'}>
                          {a.status}
                        </Badge>
                      </td>
                      {requireApproval && (
                        <td className="px-4 py-3">
                          {a.status === 'draft' ? (
                            <Button
                              size="sm"
                              isLoading={publishingId === a._id}
                              onClick={() => handleApprovePublish(a)}
                            >
                              Approve &amp; Publish
                            </Button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Candidate Performance Summaries */}
      <Card>
        <CardHeader
          title="Candidate Performance Summaries"
          description="Aggregated scores from completed organization hiring assessments (up to top 50 recent attempts)."
        />
        <CardBody className="p-0">
          {(analytics?.candidateComparison || []).length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={BarChart3}
                title="No completed candidate attempts yet"
                description="Candidate score summaries appear automatically once applicants finish assigned assessments."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3">Assessment</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Grade</th>
                    <th className="px-4 py-3">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.candidateComparison.map((r) => (
                    <tr key={r.attemptId}>
                      <td className="px-4 py-3 font-semibold text-[#0B1020]">{r.candidateName}</td>
                      <td className="px-4 py-3">{r.assessmentTitle}</td>
                      <td className="px-4 py-3 tabular-nums font-medium">{r.percentage}%</td>
                      <td className="px-4 py-3"><Badge tone="blue">{r.grade}</Badge></td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{formatDateTime(r.submittedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Recruiter Assessment & Hiring Activity */}
      <Card>
        <CardHeader
          title="Recruiter Assessment & Hiring Activity"
          description="Productivity across jobs created, assessments assigned, and interviews scheduled."
        />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Team Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Jobs Created</th>
                  <th className="px-4 py-3">Assessments Assigned</th>
                  <th className="px-4 py-3">Interviews Scheduled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(orgReport?.recruiterProductivity || []).map((m) => (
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
    </div>
  );
}
