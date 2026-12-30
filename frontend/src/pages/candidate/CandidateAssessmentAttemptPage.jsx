import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Clock, Flag, Send } from 'lucide-react';
import { assessmentsService } from '../../services/assessments.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { formatDuration, getSubjectLabel } from '../../utils/assessmentCatalog';

export function CandidateAssessmentAttemptPage() {
  const { attemptId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const [attempt, setAttempt] = useState(location.state?.attempt || null);
  const [questions, setQuestions] = useState(location.state?.attempt?.questions || []);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(null);
  const [loading, setLoading] = useState(!location.state?.attempt);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState('');

  const serverOffsetRef = useRef(0);
  const autoSubmittedRef = useRef(false);
  const pendingEventsRef = useRef([]);

  const hydrateAttempt = useCallback((payload) => {
    setAttempt(payload);
    setQuestions(payload.questions || []);
    if (payload.serverTime) {
      serverOffsetRef.current = new Date(payload.serverTime).getTime() - Date.now();
    }
    if (payload.expiresAt) {
      const rem = Math.max(0, Math.floor((new Date(payload.expiresAt).getTime() - (Date.now() + serverOffsetRef.current)) / 1000));
      setRemainingSec(rem);
    }
  }, []);

  useEffect(() => {
    const initial = location.state?.attempt;
    if (initial) {
      if (initial.serverTime) {
        serverOffsetRef.current = new Date(initial.serverTime).getTime() - Date.now();
      }
      return;
    }
    // Reloading the page fetches the persisted attempt state without losing answers
    let active = true;
    (async () => {
      try {
        const list = await assessmentsService.listAvailable();
        const all = [...(list.assessments || []), ...(list.assignedAssessments || [])];
        const match = all.find((a) => a.activeAttemptId === attemptId);
        if (!match) {
          if (active) navigate(`/candidate/assessments/attempts/${attemptId}/result`, { replace: true });
          return;
        }
        const resumed = await assessmentsService.startAttempt(match._id, {});
        if (active) hydrateAttempt(resumed);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Unable to resume this assessment attempt.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attemptId, hydrateAttempt, location.state, navigate]);

  const performSubmit = useCallback(
    async ({ auto = false } = {}) => {
      if (submitting || autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      setSubmitting(true);
      try {
        const answers = questions.map((q) => ({
          questionId: q.questionId,
          selectedDisplayIndex: q.selectedDisplayIndex ?? null,
          markedForReview: Boolean(q.markedForReview),
        }));
        const events = pendingEventsRef.current.splice(0, 20);
        await assessmentsService.submitAttempt(attemptId, { answers, monitoringEvents: events });
        toast.success(auto ? 'Time expired — assessment submitted automatically.' : 'Assessment submitted!');
        navigate(`/candidate/assessments/attempts/${attemptId}/result`, { replace: true });
      } catch (err) {
        autoSubmittedRef.current = false;
        toast.error(extractErrorMessage(err, 'Unable to submit assessment.'));
      } finally {
        setSubmitting(false);
      }
    },
    [attemptId, navigate, questions, submitting, toast]
  );

  // Countdown synced to server clock offset
  useEffect(() => {
    if (!attempt?.expiresAt) return undefined;
    const tick = () => {
      const serverNow = Date.now() + serverOffsetRef.current;
      const rem = Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - serverNow) / 1000));
      setRemainingSec(rem);
      if (rem === 0 && !autoSubmittedRef.current) {
        performSubmit({ auto: true });
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [attempt?.expiresAt, performSubmit]);

  // Optional consented non-biometric tab focus monitoring (metadata only; never auto-disqualifies)
  useEffect(() => {
    if (!attempt?.proctoringConsent) return undefined;
    const onVis = () => {
      if (document.hidden) {
        pendingEventsRef.current.push({ type: 'tab_hidden', occurredAt: new Date().toISOString() });
      }
    };
    const onBlur = () => {
      pendingEventsRef.current.push({ type: 'window_blur', occurredAt: new Date().toISOString() });
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
    };
  }, [attempt?.proctoringConsent]);

  const persistSingle = async (updatedQuestion) => {
    setSaving(true);
    setSaveError('');
    try {
      const events = pendingEventsRef.current.splice(0, 20);
      await assessmentsService.saveAnswers(attemptId, {
        answers: [
          {
            questionId: updatedQuestion.questionId,
            selectedDisplayIndex: updatedQuestion.selectedDisplayIndex ?? null,
            markedForReview: Boolean(updatedQuestion.markedForReview),
          },
        ],
        ...(events.length > 0 ? { monitoringEvents: events } : {}),
      });
    } catch (err) {
      setSaveError(extractErrorMessage(err, 'Offline — answer will retry on submit.'));
    } finally {
      setSaving(false);
    }
  };

  const selectOption = (displayIdx) => {
    setQuestions((prev) => {
      const next = [...prev];
      const updated = { ...next[currentIdx], selectedDisplayIndex: displayIdx };
      next[currentIdx] = updated;
      void persistSingle(updated);
      return next;
    });
  };

  const toggleReview = () => {
    setQuestions((prev) => {
      const next = [...prev];
      const updated = { ...next[currentIdx], markedForReview: !next[currentIdx].markedForReview };
      next[currentIdx] = updated;
      void persistSingle(updated);
      return next;
    });
  };

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={() => window.location.reload()} />;
  if (questions.length === 0) return <ErrorState message="No questions found for this attempt." />;

  const current = questions[currentIdx];
  const answeredCount = questions.filter((q) => q.selectedDisplayIndex != null).length;
  const pctDone = Math.round((answeredCount / questions.length) * 100);
  const lowTime = remainingSec !== null && remainingSec <= 120;

  return (
    <div className="space-y-4">
      {/* Top sticky bar */}
      <Card className="border-slate-200">
        <CardBody className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-bold text-[#0B1020]">{attempt?.assessment?.title}</p>
            <p className="text-xs text-slate-500">
              {getSubjectLabel(attempt?.assessment?.subject)} · {answeredCount}/{questions.length} answered ({pctDone}%)
              {saving ? ' · Saving…' : ''}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${lowTime ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-blue-200 bg-blue-50 text-[#14234A]'}`}>
              <Clock className="h-4 w-4" />
              {remainingSec === null ? '--:--' : formatDuration(remainingSec)}
            </span>
            <Button size="sm" isLoading={submitting} onClick={() => performSubmit({ auto: false })}>
              <Send className="h-3.5 w-3.5" />
              Submit
            </Button>
          </div>
        </CardBody>
      </Card>

      {saveError && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {saveError}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-4">
        {/* Question Area */}
        <Card className="lg:col-span-3">
          <CardBody className="space-y-5 p-6">
            <div className="flex items-center justify-between">
              <Badge tone="blue">Question {currentIdx + 1} of {questions.length}</Badge>
              <Button size="sm" variant={current.markedForReview ? 'primary' : 'secondary'} onClick={toggleReview}>
                <Flag className="h-3.5 w-3.5" />
                {current.markedForReview ? 'Marked for Review' : 'Mark for Review'}
              </Button>
            </div>
            <p className="text-base font-semibold leading-relaxed text-[#0B1020]">{current.questionText}</p>
            <div className="space-y-2.5">
              {(current.options || []).map((opt, idx) => {
                const selected = current.selectedDisplayIndex === idx;
                return (
                  <button
                    key={`${current.questionId}-${idx}`}
                    type="button"
                    onClick={() => selectOption(idx)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition ${
                      selected
                        ? 'border-[#3563F6] bg-[#EEF3FF] font-semibold text-[#0B1020]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${selected ? 'border-[#3563F6] bg-[#3563F6] text-white' : 'border-slate-300 text-slate-500'}`}>
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <Button variant="secondary" disabled={currentIdx === 0} onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}>
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              {currentIdx < questions.length - 1 ? (
                <Button onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}>
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button isLoading={submitting} onClick={() => performSubmit({ auto: false })}>
                  Finish & Submit
                </Button>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Navigator Palette */}
        <Card>
          <CardBody className="space-y-4 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Question Palette</p>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isActive = idx === currentIdx;
                const isAnswered = q.selectedDisplayIndex != null;
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-lg border text-xs font-bold transition ${
                      isActive
                        ? 'border-[#0B1020] bg-[#0B1020] text-white'
                        : q.markedForReview
                          ? 'border-amber-400 bg-amber-100 text-amber-900'
                          : isAnswered
                            ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="space-y-1 text-[11px] text-slate-500">
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-emerald-200" />Answered</div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-amber-200" />Marked for review</div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-slate-200" />Unanswered</div>
            </div>
            {attempt?.proctoringConsent && (
              <p className="rounded-lg border border-blue-100 bg-blue-50 p-2 text-[10px] text-blue-800">
                Optional tab-focus logging is enabled. It cannot guarantee cheating prevention and never auto-disqualifies you.
              </p>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
