import { useCallback, useEffect, useState } from 'react';
import { Briefcase, Calendar, CheckCircle2, ClipboardCheck, Sparkles, Users } from 'lucide-react';
import { reportsService } from '../../services/reports.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody } from '../../components/ui/Card';
import { ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';

export function RecruiterReportsPage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setReport(await reportsService.getRecruiterReport());
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load recruiter reports.'));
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

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const stats = [
    { label: 'Jobs Managed (My / Org)', value: `${report?.jobsManaged ?? 0} / ${report?.totalOrgJobs ?? 0}`, icon: Briefcase },
    { label: 'Applications Received', value: report?.applicationsReceived ?? 0, icon: Users },
    { label: 'Shortlisted / Progressed', value: report?.candidatesShortlisted ?? 0, icon: Sparkles },
    { label: 'Selected (Hired)', value: report?.hiringOutcomes?.hired ?? 0, icon: CheckCircle2 },
    { label: 'Assessments Completed', value: `${report?.assessmentsCompleted ?? 0} / ${report?.assessmentsAssigned ?? 0}`, icon: ClipboardCheck },
    { label: 'Assessment Completion Rate', value: `${report?.assessmentCompletionRate ?? 0}%`, icon: ClipboardCheck },
    { label: 'Avg Candidate Score', value: `${report?.averageCandidateScore ?? 0}%`, icon: Sparkles },
    { label: 'Interviews Completed', value: `${report?.interviewsCompleted ?? 0} / ${report?.interviewsScheduled ?? 0}`, icon: Calendar },
  ];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Personal Metrics"
        title="Recruiter Reports"
        description="Track your managed jobs, screening throughput, assessment completion rate, and interview activity."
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
    </div>
  );
}
