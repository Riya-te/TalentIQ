import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, ClipboardCheck, Sparkles, Trash2, XCircle } from 'lucide-react';
import { assessmentsService } from '../../services/assessments.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { DIFFICULTY_LEVELS, SUBJECT_CATALOG, getSubjectLabel } from '../../utils/assessmentCatalog';
import { formatDate } from '../../utils/formatters';

export function SuperAdminAssessmentsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('overview'); // overview | questions | discounts | config
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [analytics, setAnalytics] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [qStatusFilter, setQStatusFilter] = useState('');
  const [discounts, setDiscounts] = useState(null);
  const [config, setConfig] = useState(null);

  const [genForm, setGenForm] = useState({ subject: 'docker', topic: '', difficulty: 'beginner', count: 5 });
  const [generating, setGenerating] = useState(false);

  const [assessForm, setAssessForm] = useState({ title: '', subject: 'docker', difficulty: 'beginner', durationMinutes: 15, totalQuestions: 5 });
  const [selectedApprovedIds, setSelectedApprovedIds] = useState([]);
  const [savingAssess, setSavingAssess] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const loadTab = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'overview') {
        setAnalytics(await assessmentsService.getAdminAnalytics());
      } else if (tab === 'questions') {
        const res = await assessmentsService.listAdminQuestions({ limit: 50, ...(qStatusFilter ? { status: qStatusFilter } : {}) });
        setQuestions(res.items);
      } else if (tab === 'discounts') {
        setDiscounts(await assessmentsService.getAdminDiscounts({ limit: 50 }));
      } else {
        setConfig(await assessmentsService.getAdminConfiguration());
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load assessment management data.'));
    } finally {
      setLoading(false);
    }
  }, [tab, qStatusFilter]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadTab();
    });
    return () => {
      active = false;
    };
  }, [loadTab]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await assessmentsService.generateQuestions({
        subject: genForm.subject,
        topic: genForm.topic.trim(),
        difficulty: genForm.difficulty,
        count: Number(genForm.count),
      });
      toast.success(`Generated ${res.createdCount} question(s) queued for mandatory review.`);
      setGenForm((p) => ({ ...p, topic: '' }));
      loadTab();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'AI question generation failed.'));
    } finally {
      setGenerating(false);
    }
  };

  const handleReviewStatus = async (qId, nextStatus) => {
    try {
      await assessmentsService.updateAdminQuestion(qId, { status: nextStatus });
      toast.success(`Question marked ${nextStatus.replace('_', ' ')}.`);
      loadTab();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update question status.'));
    }
  };

  const handleDeleteQuestion = async (qId) => {
    try {
      await assessmentsService.deleteAdminQuestion(qId);
      toast.success('Unused global question deleted.');
      loadTab();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to delete question (may be in use).'));
    }
  };

  const toggleApproved = (id) => {
    setSelectedApprovedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateGlobalAssessment = async (e) => {
    e.preventDefault();
    setSavingAssess(true);
    try {
      await assessmentsService.createAdminAssessment({
        title: assessForm.title.trim(),
        subject: assessForm.subject,
        difficulty: assessForm.difficulty,
        durationSeconds: Number(assessForm.durationMinutes) * 60,
        totalQuestions: Number(assessForm.totalQuestions),
        questionIds: selectedApprovedIds,
        status: selectedApprovedIds.length >= Number(assessForm.totalQuestions) ? 'published' : 'draft',
      });
      toast.success('Global assessment created.');
      setAssessForm({ title: '', subject: 'docker', difficulty: 'beginner', durationMinutes: 15, totalQuestions: 5 });
      setSelectedApprovedIds([]);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to create global assessment.'));
    } finally {
      setSavingAssess(false);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!config) return;
    setSavingConfig(true);
    try {
      await assessmentsService.updateAdminConfiguration({
        enabled: Boolean(config.enabled),
        defaultPassingPercentage: Number(config.defaultPassingPercentage),
        couponExpiryDays: Number(config.couponExpiryDays),
        retakeCooldownHours: Number(config.retakeCooldownHours),
        maxAttemptsPerMonth: Number(config.maxAttemptsPerMonth),
        maxActiveCouponsPerCandidate: Number(config.maxActiveCouponsPerCandidate),
        discountTiers: config.discountTiers,
      });
      toast.success('Global assessment configuration saved and audited.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save configuration.'));
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Platform Library Governance · Not Company Hiring"
        title="Platform Assessments & Global Question Bank"
        description="Super Admin governs TalentIQ's global AI Question Bank (mandatory review & approval), platform-wide Candidate AI Skill Assessments, and merit-based ₹199 Premium discount rules. Company hiring assessments are operated independently by Recruiters."
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 w-fit">
        {[
          { id: 'overview', label: 'Overview & Analytics' },
          { id: 'questions', label: 'Global Question Bank' },
          { id: 'discounts', label: 'Discounts & Coupons' },
          { id: 'config', label: 'Global Configuration' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${tab === t.id ? 'bg-[#0B1020] text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTab} />
      ) : tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Total Assessments', value: analytics?.totalAssessments ?? 0 },
              { label: 'Total Attempts', value: analytics?.totalAttempts ?? 0 },
              { label: 'Completed', value: analytics?.completedAttempts ?? 0 },
              { label: 'Average Score', value: `${analytics?.averageScore ?? 0}%` },
              { label: 'Pending Review Qs', value: analytics?.questionBankStats?.pending_review ?? 0 },
            ].map((kpi) => (
              <Card key={kpi.label}>
                <CardBody>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</p>
                  <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{kpi.value}</p>
                </CardBody>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader title="Score Distribution" description="Zero fabricated scores — real platform-wide attempt data only." />
            <CardBody className="h-64">
              {(analytics?.scoreDistribution || []).length === 0 ? (
                <EmptyState icon={ClipboardCheck} title="No assessment attempts recorded yet" description="Score distribution renders automatically once candidates complete assessments." />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.scoreDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="band" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Attempts" fill="#3563F6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardBody>
          </Card>
        </div>
      ) : tab === 'questions' ? (
        <div className="space-y-6">
          {/* AI Generator */}
          <Card>
            <CardHeader
              title="Generate Questions with Gemini AI"
              description="All AI-generated MCQs are saved as Pending Review and CANNOT be published until explicitly approved by Super Admin."
            />
            <CardBody>
              <form onSubmit={handleGenerate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Subject</label>
                  <select value={genForm.subject} onChange={(e) => setGenForm((p) => ({ ...p, subject: e.target.value }))} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
                    {SUBJECT_CATALOG.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </div>
                <Input label="Topic" required value={genForm.topic} onChange={(e) => setGenForm((p) => ({ ...p, topic: e.target.value }))} placeholder="e.g. Containers, Indexing" />
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Difficulty</label>
                  <select value={genForm.difficulty} onChange={(e) => setGenForm((p) => ({ ...p, difficulty: e.target.value }))} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
                    {DIFFICULTY_LEVELS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </div>
                <Input label="Batch Size (1–10)" type="number" min="1" max="10" value={genForm.count} onChange={(e) => setGenForm((p) => ({ ...p, count: e.target.value }))} />
                <div className="flex items-end">
                  <Button type="submit" isLoading={generating} className="w-full"><Sparkles className="h-4 w-4" />Generate</Button>
                </div>
              </form>
            </CardBody>
          </Card>

          {/* Create Global Assessment from selected approved questions */}
          {selectedApprovedIds.length > 0 && (
            <Card className="border-blue-200 bg-blue-50/40">
              <CardHeader title={`Create Global Assessment (${selectedApprovedIds.length} approved question(s) selected)`} />
              <CardBody>
                <form onSubmit={handleCreateGlobalAssessment} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <Input label="Title" required value={assessForm.title} onChange={(e) => setAssessForm((p) => ({ ...p, title: e.target.value }))} placeholder="Docker Essentials" />
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">Subject</label>
                    <select value={assessForm.subject} onChange={(e) => setAssessForm((p) => ({ ...p, subject: e.target.value }))} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
                      {SUBJECT_CATALOG.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                  </div>
                  <Input label="Duration (min)" type="number" min="5" max="120" value={assessForm.durationMinutes} onChange={(e) => setAssessForm((p) => ({ ...p, durationMinutes: e.target.value }))} />
                  <Input label="Total Questions" type="number" min="5" max="50" value={assessForm.totalQuestions} onChange={(e) => setAssessForm((p) => ({ ...p, totalQuestions: e.target.value }))} />
                  <div className="flex items-end"><Button type="submit" isLoading={savingAssess} className="w-full">Save / Publish</Button></div>
                </form>
              </CardBody>
            </Card>
          )}

          {/* Question review list */}
          <Card>
            <CardHeader
              title="Question Review Queue & Bank"
              actions={
                <select value={qStatusFilter} onChange={(e) => setQStatusFilter(e.target.value)} className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs">
                  <option value="">All Statuses</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="disabled">Disabled</option>
                </select>
              }
            />
            <CardBody className="space-y-3">
              {questions.length === 0 ? (
                <EmptyState title="No global questions yet" description="Generate a batch with Gemini AI above or review pending items." />
              ) : (
                questions.map((q) => (
                  <div key={q._id} className="rounded-xl border border-slate-200 p-4 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {q.status === 'approved' && (
                          <input type="checkbox" checked={selectedApprovedIds.includes(q._id)} onChange={() => toggleApproved(q._id)} aria-label="Select question for assessment" />
                        )}
                        <Badge tone="blue">{getSubjectLabel(q.subject)}</Badge>
                        <Badge tone="neutral" className="capitalize">{q.difficulty}</Badge>
                        <Badge tone={q.status === 'approved' ? 'green' : q.status === 'pending_review' ? 'amber' : 'red'}>
                          {q.status.replace('_', ' ')}
                        </Badge>
                        <span className="text-[11px] text-slate-400">{q.source}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {q.status !== 'approved' && (
                          <Button size="sm" variant="secondary" onClick={() => handleReviewStatus(q._id, 'approved')}>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />Approve
                          </Button>
                        )}
                        {q.status === 'pending_review' && (
                          <Button size="sm" variant="secondary" onClick={() => handleReviewStatus(q._id, 'rejected')}>
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />Reject
                          </Button>
                        )}
                        {q.status === 'approved' && (
                          <Button size="sm" variant="secondary" onClick={() => handleReviewStatus(q._id, 'disabled')}>Disable</Button>
                        )}
                        <Button size="sm" variant="dangerOutline" onClick={() => handleDeleteQuestion(q._id)}>
                          <Trash2 className="h-3 w-3" />Delete
                        </Button>
                      </div>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-[#0B1020]">{q.questionText}</p>
                    <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {(q.options || []).map((opt, idx) => (
                        <li key={idx} className={`rounded-lg border px-2.5 py-1.5 ${idx === q.correctOptionIndex ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
                          {String.fromCharCode(65 + idx)}. {opt}
                        </li>
                      ))}
                    </ul>
                    {q.explanation && <p className="mt-2 text-[11px] text-slate-600"><strong>Explanation:</strong> {q.explanation}</p>}
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      ) : tab === 'discounts' ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Issued', value: discounts?.stats?.totalIssued ?? 0 },
              { label: 'Active', value: discounts?.stats?.active ?? 0 },
              { label: 'Redeemed', value: discounts?.stats?.redeemed ?? 0 },
              { label: 'Redemption Rate', value: `${discounts?.stats?.redemptionRate ?? 0}%` },
            ].map((k) => (
              <Card key={k.label}><CardBody><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k.label}</p><p className="mt-1 text-2xl font-bold text-[#0B1020] tabular-nums">{k.value}</p></CardBody></Card>
            ))}
          </div>
          <Card>
            <CardBody className="p-0">
              {(discounts?.coupons || []).length === 0 ? (
                <div className="p-8"><EmptyState title="No coupons issued yet" description="Merit coupons are minted automatically when candidates score ≥70% on global assessments." /></div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Candidate</th><th className="px-4 py-3">Discount</th><th className="px-4 py-3">Payable</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Expires</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {discounts.coupons.map((c) => (
                        <tr key={c._id}>
                          <td className="px-4 py-3 font-mono font-bold">{c.code}</td>
                          <td className="px-4 py-3">{c.candidateId?.email || '—'}</td>
                          <td className="px-4 py-3">{c.discountPercentage}% ({c.scorePercentage}%)</td>
                          <td className="px-4 py-3 tabular-nums">₹{(c.discountedAmountPaise / 100).toFixed(2)}</td>
                          <td className="px-4 py-3"><Badge tone={c.effectiveStatus === 'redeemed' ? 'blue' : c.effectiveStatus === 'active' ? 'green' : 'neutral'}>{c.effectiveStatus}</Badge></td>
                          <td className="px-4 py-3 tabular-nums">{formatDate(c.expiresAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader title="Global Assessment & Discount Rules" description="Saved to authoritative AssessmentConfiguration singleton (audited on update)." />
          <CardBody>
            {config && (
              <form onSubmit={handleSaveConfig} className="space-y-4">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input type="checkbox" checked={Boolean(config.enabled)} onChange={(e) => setConfig((p) => ({ ...p, enabled: e.target.checked }))} />
                  Enable global candidate assessments
                </label>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Input label="Default Passing %" type="number" min="0" max="100" value={config.defaultPassingPercentage} onChange={(e) => setConfig((p) => ({ ...p, defaultPassingPercentage: e.target.value }))} />
                  <Input label="Coupon Expiry (days)" type="number" min="1" max="180" value={config.couponExpiryDays} onChange={(e) => setConfig((p) => ({ ...p, couponExpiryDays: e.target.value }))} />
                  <Input label="Retake Cooldown (hours)" type="number" min="0" max="720" value={config.retakeCooldownHours} onChange={(e) => setConfig((p) => ({ ...p, retakeCooldownHours: e.target.value }))} />
                  <Input label="Max Attempts / Month" type="number" min="1" max="30" value={config.maxAttemptsPerMonth} onChange={(e) => setConfig((p) => ({ ...p, maxAttemptsPerMonth: e.target.value }))} />
                </div>
                <div className="flex justify-end"><Button type="submit" isLoading={savingConfig}>Save Global Configuration</Button></div>
              </form>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
