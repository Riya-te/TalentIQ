import { useCallback, useEffect, useState } from 'react';
import { Award, BarChart3, ClipboardCheck, Layers } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';

export function SuperAdminAssessmentsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await superAdminService.getAssessments());
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load assessment metrics.'));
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

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Assessment Analytics"
        title="Candidate AI Assessments"
        description="Readiness view for participation, completion rates, subject/difficulty performance, score distributions, and discount eligibility."
      >
        <Badge tone="amber">Phase 2 Module — Awaiting Launch</Badge>
      </PageBanner>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Total Assessments', value: data?.totalAssessments ?? 0 },
          { label: 'Total Attempts', value: data?.totalAttempts ?? 0 },
          { label: 'Completion Rate', value: `${data?.completionRate ?? 0}%` },
          { label: 'Average Score', value: `${data?.averageScore ?? 0}%` },
          { label: 'Discount Eligible', value: data?.discountEligibleAttempts ?? 0 },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardBody>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</p>
              <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{kpi.value}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Subject-wise Participation" description="Zero fabricated counts — activates with Phase 2 assessments." />
          <CardBody className="py-8">
            <EmptyState icon={Layers} title="No subject participation yet" description={data?.note} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Difficulty-wise Performance" description="Easy / Medium / Hard accuracy breakdown." />
          <CardBody className="py-8">
            <EmptyState icon={BarChart3} title="No difficulty metrics yet" description="Populates automatically once candidates submit assessment attempts." />
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Score Distribution" description="Answer keys and private question data are never exposed in platform analytics." />
          <CardBody className="py-8">
            <EmptyState icon={ClipboardCheck} title="No assessment attempts recorded yet" description="Real score buckets render once Phase 2 assessments launch." />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Discount Eligibility Statistics" description="Server-verified discount eligibility rules." />
          <CardBody className="py-8">
            <EmptyState icon={Award} title="No eligible discount awards yet" description="Configure draft defaults under Super Admin Settings for Phase 2 launch." />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
