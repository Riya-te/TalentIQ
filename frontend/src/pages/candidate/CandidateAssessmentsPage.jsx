import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, BarChart3, Clock, PlayCircle, ShieldCheck, Sparkles, X } from 'lucide-react';
import { assessmentsService } from '../../services/assessments.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { ASSESSMENT_CATEGORIES, DIFFICULTY_LEVELS, getSubjectLabel } from '../../utils/assessmentCatalog';
import { formatDateTime } from '../../utils/formatters';

export function CandidateAssessmentsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('');
  const [difficulty, setDifficulty] = useState('');

  const [selected, setSelected] = useState(null); // { assessment, assignmentId }
  const [rules, setRules] = useState([]);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [proctoringConsent, setProctoringConsent] = useState(false);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (category) params.category = category;
      if (difficulty) params.difficulty = difficulty;
      setData(await assessmentsService.listAvailable(params));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load assessments.'));
    } finally {
      setLoading(false);
    }
  }, [category, difficulty]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const openStartModal = async (item) => {
    if (item.activeAttemptId) {
      navigate(`/candidate/assessments/attempts/${item.activeAttemptId}`);
      return;
    }
    try {
      const details = await assessmentsService.getDetails(item._id);
      setRules(details.rules || []);
      setAcceptedRules(false);
      setProctoringConsent(false);
      setSelected({ assessment: details.assessment, assignmentId: item.assignmentId });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to load assessment instructions.'));
    }
  };

  const handleStart = async () => {
    if (!selected || !acceptedRules) return;
    setStarting(true);
    try {
      const payload = {
        proctoringConsent,
        ...(selected.assignmentId ? { assignmentId: selected.assignmentId } : {}),
      };
      const started = await assessmentsService.startAttempt(selected.assessment._id, payload);
      setSelected(null);
      navigate(`/candidate/assessments/attempts/${started.attemptId}`, { state: { attempt: started } });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to start assessment.'));
    } finally {
      setStarting(false);
    }
  };

  if (loading) return <ListSkeleton rows={5} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const globalList = data?.assessments || [];
  const assignedList = data?.assignedAssessments || [];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Skill Verification & Rewards"
        title="AI Skill Assessments"
        description="Complete timed technical MCQ assessments to benchmark your skills and earn merit-based discounts on TalentIQ Premium (₹199 / 30 days)."
        actions={
          <Link to="/candidate/assessments/performance">
            <Button variant="secondary" size="sm">
              <BarChart3 className="h-3.5 w-3.5" />
              My Performance & Coupons
            </Button>
          </Link>
        }
      >
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="blue">90–100%: 30% Off</Badge>
          <Badge tone="indigo">80–89%: 20% Off</Badge>
          <Badge tone="green">70–79%: 10% Off</Badge>
        </div>
      </PageBanner>

      {/* Section A: TalentIQ AI Skill Assessments */}
      <div className="rounded-xl border border-blue-100 bg-white px-5 py-4">
        <h2 className="text-sm font-bold text-[#0B1020]">A. TalentIQ AI Skill Assessments</h2>
        <p className="mt-0.5 text-xs text-slate-600">
          Platform-wide skill evaluations with performance history, skill-gap breakdown, and merit-based discount eligibility for TalentIQ Premium (₹199 / 30 days).
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setCategory('')}
          className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
            category === '' ? 'border-[#3563F6] bg-[#3563F6] text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          All Categories
        </button>
        {ASSESSMENT_CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setCategory(c.key)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              category === c.key ? 'border-[#3563F6] bg-[#3563F6] text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {c.label}
          </button>
        ))}
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="ml-auto h-8 rounded-full border border-slate-300 bg-white px-3 text-xs text-slate-700"
        >
          <option value="">All Levels</option>
          {DIFFICULTY_LEVELS.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
      </div>

      {/* Global published assessments */}
      {globalList.length === 0 ? (
        <Card>
          <CardBody className="py-12">
            <EmptyState
              icon={Sparkles}
              title="No published assessments available yet"
              description="Assessments appear here once Super Admin reviews and approves questions and publishes an assessment. Job search and applications remain completely free."
            />
          </CardBody>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {globalList.map((item) => (
            <Card key={item._id} className="flex flex-col">
              <CardBody className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <Badge tone="blue">{getSubjectLabel(item.subject)}</Badge>
                  <Badge tone={item.difficulty === 'advanced' ? 'red' : item.difficulty === 'intermediate' ? 'amber' : 'green'} className="capitalize">
                    {item.difficulty}
                  </Badge>
                </div>
                <h3 className="mt-3 text-base font-bold text-[#0B1020]">{item.title}</h3>
                {item.description && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p>}
                <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{Math.round((item.durationSeconds || 0) / 60)} min</span>
                  <span>{item.totalQuestions} MCQs</span>
                  <span>Pass: {item.passingPercentage ?? 70}%</span>
                </div>
                {item.lastAttempt && (
                  <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-emerald-700">
                    <Award className="h-3.5 w-3.5" />
                    Last score: {item.lastAttempt.percentage}% ({item.lastAttempt.grade})
                  </p>
                )}
                <div className="mt-auto pt-4">
                  <Button
                    className="w-full"
                    disabled={item.onCooldown && !item.activeAttemptId}
                    onClick={() => openStartModal(item)}
                  >
                    <PlayCircle className="h-4 w-4" />
                    {item.activeAttemptId
                      ? 'Resume Assessment'
                      : item.onCooldown
                        ? 'On Retake Cooldown'
                        : 'Start Assessment'}
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {/* Section B: Recruiter-Assigned Hiring Assessments (ALWAYS visible with explicit empty state) */}
      <Card className="border-indigo-200 bg-indigo-50/30">
        <CardHeader
          title="B. Recruiter-Assigned Hiring Assessments"
          description="Connected to company job applications and assigned by recruiters for hiring evaluation. Results are shared only with authorized hiring personnel — these tests NEVER generate TalentIQ Premium discount coupons."
        />
        <CardBody>
          {assignedList.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No hiring assessments assigned yet"
              description="When a recruiter assigns a company screening assessment for one of your job applications, it will appear here with its deadline."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {assignedList.map((item) => (
                <div key={item.assignmentId || item._id} className="rounded-xl border border-indigo-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0B1020]">{item.title}</p>
                      <p className="text-xs text-slate-500">{item.organizationName} · {getSubjectLabel(item.subject)}</p>
                    </div>
                    <Badge tone="indigo" className="capitalize">{item.difficulty}</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{Math.round((item.durationSeconds || 0) / 60)} min</span>
                    <span>{item.totalQuestions} questions</span>
                    {item.deadlineAt && <span>Due: {formatDateTime(item.deadlineAt)}</span>}
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-indigo-700">Hiring evaluation only · No Premium discount eligibility</p>
                  <div className="mt-4 flex justify-end">
                    <Button size="sm" onClick={() => openStartModal(item)}>
                      <PlayCircle className="h-3.5 w-3.5" />
                      {item.activeAttemptId ? 'Resume Assessment' : 'View Rules & Start'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Instructions & Consent Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1020]">{selected.assessment.title}</h3>
                <p className="text-xs text-slate-500">
                  {getSubjectLabel(selected.assessment.subject)} · {Math.round(selected.assessment.durationSeconds / 60)} min · {selected.assessment.totalQuestions} MCQs
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 list-disc space-y-1.5 pl-5 text-xs text-slate-700">
              {rules.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <label className="flex items-start gap-2">
                <input type="checkbox" checked={acceptedRules} onChange={(e) => setAcceptedRules(e.target.checked)} className="mt-0.5" />
                <span>I have read and agree to the timed assessment instructions.</span>
              </label>
              <label className="flex items-start gap-2 text-slate-600">
                <input type="checkbox" checked={proctoringConsent} onChange={(e) => setProctoringConsent(e.target.checked)} className="mt-0.5" />
                <span className="inline-flex items-start gap-1">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3563F6]" />
                  Optional: allow lightweight tab-focus event logging (no webcam/audio/biometrics; never auto-disqualifies).
                </span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setSelected(null)}>Cancel</Button>
              <Button disabled={!acceptedRules} isLoading={starting} onClick={handleStart}>Begin Timed Assessment</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
