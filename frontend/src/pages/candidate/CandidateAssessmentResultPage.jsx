import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, CheckCircle2, Crown, XCircle } from 'lucide-react';
import { assessmentsService } from '../../services/assessments.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDuration } from '../../utils/assessmentCatalog';

export function CandidateAssessmentResultPage() {
  const { attemptId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await assessmentsService.getMyAttemptResult(attemptId));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load assessment result.'));
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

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

  const { attempt, assessment, coupon, review = [] } = data || {};
  const tone = attempt?.percentage >= 90 ? 'green' : attempt?.percentage >= 70 ? 'blue' : 'amber';

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Assessment Result"
        title={assessment?.title || 'Assessment Summary'}
        description={data?.certificationNotice}
        actions={
          <Link to="/candidate/assessments/performance">
            <Button variant="secondary" size="sm">View All Performance</Button>
          </Link>
        }
      >
        <Badge tone={tone}>{attempt?.grade} · {attempt?.percentage}%</Badge>
      </PageBanner>

      {/* Earned merit coupon banner */}
      {coupon && (
        <Card className="border-emerald-200 bg-emerald-50/70">
          <CardBody className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-start gap-3">
              <Award className="mt-0.5 h-6 w-6 text-emerald-700" />
              <div>
                <p className="font-bold text-emerald-950">You earned {coupon.discountPercentage}% off TalentIQ Premium!</p>
                <p className="text-xs text-emerald-800">
                  Coupon code: <strong className="font-mono">{coupon.code}</strong> — Pay ₹{(coupon.discountedAmountPaise / 100).toFixed(2)} instead of ₹{(coupon.originalAmountPaise / 100).toFixed(2)} (Test Mode).
                </p>
              </div>
            </div>
            <Link to={`/candidate/premium?coupon=${encodeURIComponent(coupon.code)}`}>
              <Button>
                <Crown className="h-4 w-4" />
                Apply on Premium Plan
              </Button>
            </Link>
          </CardBody>
        </Card>
      )}

      {/* Score KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Score', value: `${attempt?.percentage ?? 0}%` },
          { label: 'Correct', value: attempt?.correctCount ?? 0 },
          { label: 'Incorrect', value: attempt?.incorrectCount ?? 0 },
          { label: 'Unanswered', value: attempt?.unansweredCount ?? 0 },
          { label: 'Time Taken', value: formatDuration(attempt?.timeTakenSeconds) },
        ].map((k) => (
          <Card key={k.label}>
            <CardBody className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k.label}</p>
              <p className="mt-1 text-2xl font-bold text-[#0B1020] tabular-nums">{k.value}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      {/* Topic Breakdown */}
      {(attempt?.topicBreakdown || []).length > 0 && (
        <Card>
          <CardHeader title="Topic-wise Performance" description="Focus revision on topics below 70%." />
          <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {attempt.topicBreakdown.map((t) => (
              <div key={t.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-[#0B1020]">{t.key}</span>
                  <span className="font-bold tabular-nums">{t.percentage}%</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{t.correct}/{t.total} correct</p>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      {/* Answer Review & Explanations */}
      <Card>
        <CardHeader title="Answer Explanations" description="Released only after final submission." />
        <CardBody className="space-y-4">
          {review.map((q, idx) => (
            <div key={q.questionId} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-start gap-2">
                {q.isCorrect ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0B1020]">{idx + 1}. {q.questionText}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Your answer: <strong>{q.selectedDisplayIndex != null ? q.options[q.selectedDisplayIndex] : 'Unanswered'}</strong>
                    {' · '}
                    Correct: <strong className="text-emerald-700">{q.options[q.correctDisplayIndex]}</strong>
                  </p>
                  <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">{q.explanation}</p>
                </div>
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
