import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Crown } from 'lucide-react';
import { assessmentsService } from '../../services/assessments.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { getSubjectLabel } from '../../utils/assessmentCatalog';
import { formatDate, formatDateTime } from '../../utils/formatters';

export function CandidateAssessmentPerformancePage() {
  const [attemptsData, setAttemptsData] = useState(null);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [att, cpn] = await Promise.all([
        assessmentsService.listMyAttempts({ limit: 30 }),
        assessmentsService.listMyCoupons(),
      ]);
      setAttemptsData(att);
      setCoupons(cpn);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load assessment performance.'));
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

  const perf = attemptsData?.performance || {};
  const history = attemptsData?.items || [];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Progress & Merit Rewards"
        title="Assessment Performance"
        description="Track your scores, subject-wise progress, assessment history, and earned TalentIQ Premium discount coupons."
        actions={
          <Link to="/candidate/assessments">
            <Button variant="secondary" size="sm">Take Assessment</Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Assessments Taken', value: perf.totalTaken ?? 0 },
          { label: 'Average Score', value: `${perf.averageScore ?? 0}%` },
          { label: 'Best Score', value: `${perf.bestScore ?? 0}%` },
          { label: 'Active Coupons', value: coupons.filter((c) => c.effectiveStatus === 'active').length },
        ].map((k) => (
          <Card key={k.label}>
            <CardBody className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k.label}</p>
              <p className="mt-1 text-2xl font-bold text-[#0B1020] tabular-nums">{k.value}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      {/* Coupons */}
      <Card>
        <CardHeader title="My Merit Discount Coupons" description="Apply an active coupon on the TalentIQ Premium page (Test Mode)." />
        <CardBody>
          {coupons.length === 0 ? (
            <EmptyState icon={Award} title="No coupons earned yet" description="Score 70% or higher on any global TalentIQ assessment to earn 10%–30% off Premium." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {coupons.map((c) => (
                <div key={c._id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#0B1020]">{c.code}</p>
                    <p className="text-xs text-slate-600">{c.discountPercentage}% off · Pay ₹{(c.discountedAmountPaise / 100).toFixed(2)}</p>
                    <p className="text-[11px] text-slate-500">Expires {formatDate(c.expiresAt)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <Badge tone={c.effectiveStatus === 'active' ? 'green' : c.effectiveStatus === 'redeemed' ? 'blue' : 'neutral'}>
                      {c.effectiveStatus}
                    </Badge>
                    {c.effectiveStatus === 'active' && (
                      <Link to={`/candidate/premium?coupon=${encodeURIComponent(c.code)}`}>
                        <Button size="sm"><Crown className="h-3 w-3" />Use</Button>
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Score Trend Over Time" />
          <CardBody className="h-64">
            {(perf.scoreTrend || []).length === 0 ? (
              <EmptyState title="No completed attempts yet" description="Your score progression renders here automatically." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={perf.scoreTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="percentage" name="Score %" stroke="#3563F6" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Subject-wise Average Score" />
          <CardBody className="h-64">
            {(perf.bySubject || []).length === 0 ? (
              <EmptyState title="No subject stats yet" description="Complete assessments to compare subjects." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perf.bySubject}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="averageScore" name="Avg %" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
      </div>

      {/* History */}
      <Card>
        <CardHeader title="Attempt History" />
        <CardBody className="p-0">
          {history.length === 0 ? (
            <div className="p-8"><EmptyState title="No attempts yet" description="Start your first assessment from AI Skill Assessments." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Assessment</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((h) => (
                    <tr key={h._id}>
                      <td className="px-4 py-3 font-semibold text-[#0B1020]">{h.assessmentId?.title || 'Assessment'}</td>
                      <td className="px-4 py-3">{getSubjectLabel(h.assessmentId?.subject)}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{formatDateTime(h.submittedAt || h.createdAt)}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{h.percentage != null ? `${h.percentage}%` : '—'}</td>
                      <td className="px-4 py-3"><Badge tone={h.status === 'in_progress' ? 'amber' : 'green'}>{h.status}</Badge></td>
                      <td className="px-4 py-3">
                        <Link to={`/candidate/assessments/attempts/${h._id}${h.status === 'in_progress' ? '' : '/result'}`}>
                          <Button size="sm" variant="secondary">{h.status === 'in_progress' ? 'Resume' : 'View Result'}</Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
