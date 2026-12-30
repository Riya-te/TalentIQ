import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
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
        description="Participation, completion rates, score distributions, and discount eligibility statistics."
      >
        <Badge tone="amber">Phase 2 Module — Awaiting Launch</Badge>
      </PageBanner>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Assessments', value: data?.totalAssessments ?? 0 },
          { label: 'Completed Attempts', value: data?.totalAttempts ?? 0 },
          { label: 'Average Score', value: `${data?.averageScore ?? 0}%` },
          { label: 'Discount Eligible', value: data?.discountEligibleAttempts ?? 0 },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardBody>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</p>
              <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{kpi.value}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader title="Score Distribution" description="Zero fabricated scores — real charts activate once Phase 2 assessments launch." />
        <CardBody className="py-10">
          <EmptyState
            icon={ClipboardCheck}
            title="No assessment attempts recorded yet"
            description={data?.note || 'Assessment analytics will populate automatically in Phase 2.'}
          />
        </CardBody>
      </Card>
    </div>
  );
}
