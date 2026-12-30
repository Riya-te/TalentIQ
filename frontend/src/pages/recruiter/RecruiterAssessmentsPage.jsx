import { useCallback, useEffect, useState } from 'react';
import { BookOpen, ClipboardCheck, Layers, PlusCircle, Send } from 'lucide-react';
import { assessmentsService } from '../../services/assessments.service';
import { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { DIFFICULTY_LEVELS, SUBJECT_CATALOG, getSubjectLabel } from '../../utils/assessmentCatalog';
import { formatDateTime } from '../../utils/formatters';

const DEFAULT_PERMS = {
  canManageJobs: true,
  canCreateQuestions: true,
  canBrowseGlobalLibrary: true,
  canAssignAssessments: true,
  canViewAssessmentResults: true,
  canManageOrgAssessments: false,
};

export function RecruiterAssessmentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';
  const perms = isAdmin
    ? { canManageJobs: true, canCreateQuestions: true, canBrowseGlobalLibrary: true, canAssignAssessments: true, canViewAssessmentResults: true, canManageOrgAssessments: true }
    : { ...DEFAULT_PERMS, ...(user?.permissions || {}) };

  const [tab, setTab] = useState('assignments');
  const [assessments, setAssessments] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [customQuestions, setCustomQuestions] = useState([]);
  const [libraryQuestions, setLibraryQuestions] = useState([]);
  const [libraryBlockedMsg, setLibraryBlockedMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [assignForm, setAssignForm] = useState({ assessmentId: '', candidateId: '', deadlineAt: '' });
  const [qForm, setQForm] = useState({
    subject: 'aws',
    topic: '',
    difficulty: 'intermediate',
    questionText: '',
    opt0: '',
    opt1: '',
    opt2: '',
    opt3: '',
    correctOptionIndex: 0,
    explanation: '',
    status: 'approved',
  });
  const [aForm, setAForm] = useState({
    title: '',
    subject: 'aws',
    difficulty: 'intermediate',
    durationMinutes: 20,
    totalQuestions: 1,
    passingPercentage: 70,
    status: 'draft',
    selectedIds: [],
  });

  const loadCore = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [aList, asnRes] = await Promise.all([
        assessmentsService.listRecruiterAssessments(),
        assessmentsService.listRecruiterAssignments({ limit: 50 }),
      ]);
      setAssessments(aList);
      setAssignments(asnRes.items);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load hiring assessments.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadQuestions = useCallback(async () => {
    if (!perms.canCreateQuestions && !perms.canManageOrgAssessments) return;
    try {
      const res = await assessmentsService.listRecruiterQuestions({ limit: 100 });
      setCustomQuestions(res.items);
    } catch {
      // Permission-gated gracefully
    }
  }, [perms.canCreateQuestions, perms.canManageOrgAssessments]);

  const loadLibrary = useCallback(async () => {
    if (!perms.canBrowseGlobalLibrary) {
      setLibraryBlockedMsg('Your Organization Admin has not enabled global question library browsing for your account.');
      return;
    }
    setLibraryBlockedMsg('');
    try {
      const res = await assessmentsService.listRecruiterLibrary({ limit: 100 });
      setLibraryQuestions(res.items);
    } catch (err) {
      setLibraryBlockedMsg(extractErrorMessage(err, 'Global question library is unavailable for your organization.'));
    }
  }, [perms.canBrowseGlobalLibrary]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        loadCore();
        loadQuestions();
        loadLibrary();
      }
    });
    return () => {
      active = false;
    };
  }, [loadCore, loadQuestions, loadLibrary]);

  const handleAssign = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await assessmentsService.assignRecruiterAssessment(assignForm.assessmentId, {
        candidateId: assignForm.candidateId.trim(),
        deadlineAt: new Date(assignForm.deadlineAt).toISOString(),
      });
      toast.success('Assessment assigned to applicant.');
      setAssignForm({ assessmentId: '', candidateId: '', deadlineAt: '' });
      loadCore();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to assign assessment.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await assessmentsService.createRecruiterQuestion({
        subject: qForm.subject,
        topic: qForm.topic.trim(),
        difficulty: qForm.difficulty,
        questionText: qForm.questionText.trim(),
        options: [qForm.opt0, qForm.opt1, qForm.opt2, qForm.opt3].map((s) => s.trim()),
        correctOptionIndex: Number(qForm.correctOptionIndex),
        explanation: qForm.explanation.trim(),
        status: qForm.status,
      });
      toast.success('Custom organization question saved.');
      setQForm((p) => ({ ...p, topic: '', questionText: '', opt0: '', opt1: '', opt2: '', opt3: '', explanation: '' }));
      loadQuestions();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to create custom question.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAssessment = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await assessmentsService.createRecruiterAssessment({
        title: aForm.title.trim(),
        subject: aForm.subject,
        difficulty: aForm.difficulty,
        durationSeconds: Math.max(60, Number(aForm.durationMinutes) * 60),
        totalQuestions: Number(aForm.totalQuestions),
        passingPercentage: Number(aForm.passingPercentage),
        status: aForm.status,
        questionIds: aForm.selectedIds,
      });
      toast.success(`Assessment saved as ${aForm.status}.`);
      setAForm((p) => ({ ...p, title: '', selectedIds: [] }));
      loadCore();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to create assessment.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleSelectQ = (id) => {
    setAForm((p) => {
      const exists = p.selectedIds.includes(id);
      const next = exists ? p.selectedIds.filter((x) => x !== id) : [...p.selectedIds, id];
      return { ...p, selectedIds: next, totalQuestions: Math.max(1, next.length) };
    });
  };

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={loadCore} />;

  const tabs = [
    { key: 'assignments', label: 'Assignments & Scores', icon: Send },
    { key: 'questions', label: 'Custom Questions', icon: PlusCircle },
    { key: 'library', label: 'Global Library (Optional)', icon: BookOpen },
    { key: 'builder', label: 'Assessment Builder', icon: Layers },
  ];

  const publishedAssessments = assessments.filter((a) => a.status === 'published');
  const poolQuestions = [
    ...customQuestions.filter((q) => q.status === 'approved').map((q) => ({ ...q, _source: 'Org Custom' })),
    ...libraryQuestions.map((q) => ({ ...q, _source: 'Global Library' })),
  ];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Hiring Evaluation"
        title="Recruiter Assessment Operations"
        description="Build custom organization assessments, optionally borrow approved global questions, assign tests to applicants, and review candidate scores—gated by Organization Admin permissions."
      />

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === t.key
                  ? 'bg-[#3563F6] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'assignments' && (
        <div className="space-y-6">
          {perms.canAssignAssessments && (
            <Card>
              <CardHeader title="Assign Published Assessment" description="Applicants must belong to an active or past application in your organization." />
              <CardBody>
                <form onSubmit={handleAssign} className="grid gap-3 sm:grid-cols-4">
                  <select required value={assignForm.assessmentId} onChange={(e) => setAssignForm((p) => ({ ...p, assessmentId: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                    <option value="">Select assessment</option>
                    {publishedAssessments.map((a) => <option key={a._id} value={a._id}>{a.title} ({getSubjectLabel(a.subject)})</option>)}
                  </select>
                  <Input required placeholder="Applicant User ID" value={assignForm.candidateId} onChange={(e) => setAssignForm((p) => ({ ...p, candidateId: e.target.value }))} />
                  <Input required type="datetime-local" value={assignForm.deadlineAt} onChange={(e) => setAssignForm((p) => ({ ...p, deadlineAt: e.target.value }))} />
                  <Button type="submit" isLoading={saving}>Assign</Button>
                </form>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Assignment Tracking" />
            <CardBody className="p-0">
              {assignments.length === 0 ? (
                <div className="p-8"><EmptyState icon={ClipboardCheck} title="No candidate assessments assigned" description="Assign a published organization assessment above." /></div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr><th className="px-4 py-3">Candidate</th><th className="px-4 py-3">Assessment</th><th className="px-4 py-3">Deadline</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Score</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {assignments.map((asn) => (
                        <tr key={asn._id}>
                          <td className="px-4 py-3 font-semibold text-[#0B1020]">{asn.candidateId?.fullName || '—'}</td>
                          <td className="px-4 py-3">{asn.assessmentId?.title || '—'}</td>
                          <td className="px-4 py-3 tabular-nums">{formatDateTime(asn.deadlineAt)}</td>
                          <td className="px-4 py-3"><Badge tone={asn.effectiveStatus === 'completed' ? 'green' : asn.effectiveStatus === 'expired' ? 'red' : 'blue'}>{asn.effectiveStatus}</Badge></td>
                          <td className="px-4 py-3 tabular-nums">{perms.canViewAssessmentResults && asn.attemptId?.percentage != null ? `${asn.attemptId.percentage}% (${asn.attemptId.grade})` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'questions' && (
        <div className="space-y-6">
          {!perms.canCreateQuestions ? (
            <Card><CardBody className="text-sm text-slate-600">Your Organization Admin has disabled custom question authoring for your account.</CardBody></Card>
          ) : (
            <>
              <Card>
                <CardHeader title="Author Custom Organization Question" description="Scoped strictly to your organization." />
                <CardBody>
                  <form onSubmit={handleCreateQuestion} className="grid gap-3 sm:grid-cols-3">
                    <select value={qForm.subject} onChange={(e) => setQForm((p) => ({ ...p, subject: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                      {SUBJECT_CATALOG.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                    <Input required placeholder="Topic (e.g. IAM, Indexing)" value={qForm.topic} onChange={(e) => setQForm((p) => ({ ...p, topic: e.target.value }))} />
                    <select value={qForm.difficulty} onChange={(e) => setQForm((p) => ({ ...p, difficulty: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                      {DIFFICULTY_LEVELS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                    <div className="sm:col-span-3">
                      <Input required placeholder="Question prompt..." value={qForm.questionText} onChange={(e) => setQForm((p) => ({ ...p, questionText: e.target.value }))} />
                    </div>
                    <Input required placeholder="Option A" value={qForm.opt0} onChange={(e) => setQForm((p) => ({ ...p, opt0: e.target.value }))} />
                    <Input required placeholder="Option B" value={qForm.opt1} onChange={(e) => setQForm((p) => ({ ...p, opt1: e.target.value }))} />
                    <Input required placeholder="Option C" value={qForm.opt2} onChange={(e) => setQForm((p) => ({ ...p, opt2: e.target.value }))} />
                    <Input required placeholder="Option D" value={qForm.opt3} onChange={(e) => setQForm((p) => ({ ...p, opt3: e.target.value }))} />
                    <select value={qForm.correctOptionIndex} onChange={(e) => setQForm((p) => ({ ...p, correctOptionIndex: Number(e.target.value) }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                      <option value={0}>Correct: Option A</option>
                      <option value={1}>Correct: Option B</option>
                      <option value={2}>Correct: Option C</option>
                      <option value={3}>Correct: Option D</option>
                    </select>
                    <select value={qForm.status} onChange={(e) => setQForm((p) => ({ ...p, status: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                      <option value="approved">Approved</option>
                      <option value="pending_review">Pending Review</option>
                    </select>
                    <div className="sm:col-span-2">
                      <Input required placeholder="Short explanation for internal review..." value={qForm.explanation} onChange={(e) => setQForm((p) => ({ ...p, explanation: e.target.value }))} />
                    </div>
                    <Button type="submit" isLoading={saving}>Save Question</Button>
                  </form>
                </CardBody>
              </Card>
              <Card>
                <CardHeader title={`Organization Custom Questions (${customQuestions.length})`} />
                <CardBody className="space-y-2.5">
                  {customQuestions.length === 0 ? (
                    <p className="text-xs text-slate-500">No custom questions created yet.</p>
                  ) : customQuestions.map((q) => (
                    <div key={q._id} className="rounded-xl border border-slate-200 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B1020]">{q.questionText}</span>
                        <div className="flex gap-1.5">
                          <Badge tone="blue">{getSubjectLabel(q.subject)}</Badge>
                          <Badge tone={q.status === 'approved' ? 'green' : 'amber'}>{q.status}</Badge>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardBody>
              </Card>
            </>
          )}
        </div>
      )}

      {tab === 'library' && (
        <Card>
          <CardHeader title="Approved Global Question Library (Optional)" description="Answer keys and explanations are strictly hidden in library previews." />
          <CardBody className="space-y-2.5">
            {libraryBlockedMsg ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">{libraryBlockedMsg}</p>
            ) : libraryQuestions.length === 0 ? (
              <p className="text-xs text-slate-500">No approved global questions are currently available.</p>
            ) : libraryQuestions.map((q) => (
              <div key={q._id} className="rounded-xl border border-slate-200 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#0B1020]">{q.questionText}</p>
                  <div className="flex gap-1.5">
                    <Badge tone="blue">{getSubjectLabel(q.subject)}</Badge>
                    <Badge tone="neutral">{q.difficulty}</Badge>
                  </div>
                </div>
                <p className="mt-1 text-slate-500">Topic: {q.topic}</p>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      {tab === 'builder' && (
        <div className="space-y-6">
          {!perms.canManageOrgAssessments ? (
            <Card><CardBody className="text-sm text-slate-600">Building and publishing organization assessments requires the <span className="font-semibold">canManageOrgAssessments</span> permission from your Organization Admin.</CardBody></Card>
          ) : (
            <Card>
              <CardHeader title="Create Organization Assessment" description="Org assessments never mint platform ₹199 discount coupons. If your org requires admin publish approval, save as Draft." />
              <CardBody>
                <form onSubmit={handleCreateAssessment} className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input required placeholder="Assessment Title" value={aForm.title} onChange={(e) => setAForm((p) => ({ ...p, title: e.target.value }))} />
                    <select value={aForm.subject} onChange={(e) => setAForm((p) => ({ ...p, subject: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                      {SUBJECT_CATALOG.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                    <select value={aForm.difficulty} onChange={(e) => setAForm((p) => ({ ...p, difficulty: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                      {DIFFICULTY_LEVELS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                    <Input type="number" min={5} max={120} label="Duration (min)" value={aForm.durationMinutes} onChange={(e) => setAForm((p) => ({ ...p, durationMinutes: e.target.value }))} />
                    <Input type="number" min={0} max={100} label="Passing (%)" value={aForm.passingPercentage} onChange={(e) => setAForm((p) => ({ ...p, passingPercentage: e.target.value }))} />
                    <label className="block text-sm">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-700">Status</span>
                      <select value={aForm.status} onChange={(e) => setAForm((p) => ({ ...p, status: e.target.value }))} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                      </select>
                    </label>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold text-slate-700">Select Approved Questions ({aForm.selectedIds.length} selected — minimum 5 required)</p>
                    <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2">
                      {poolQuestions.length === 0 ? (
                        <p className="p-2 text-xs text-slate-500">Add approved custom questions or enable the global library first.</p>
                      ) : poolQuestions.map((q) => (
                        <label key={q._id} className="flex cursor-pointer items-center justify-between gap-2 rounded-lg p-2 text-xs hover:bg-slate-50">
                          <span className="flex items-center gap-2">
                            <input type="checkbox" checked={aForm.selectedIds.includes(q._id)} onChange={() => toggleSelectQ(q._id)} className="h-4 w-4 rounded border-slate-300 text-[#3563F6]" />
                            <span className="line-clamp-1 font-medium text-slate-800">{q.questionText}</span>
                          </span>
                          <Badge tone={q._source === 'Org Custom' ? 'green' : 'blue'}>{q._source}</Badge>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" isLoading={saving} disabled={aForm.selectedIds.length < 5}>Create Assessment</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title={`Organization Assessments (${assessments.length})`} />
            <CardBody className="space-y-2 text-xs">
              {assessments.map((a) => (
                <div key={a._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold text-[#0B1020]">{a.title}</p>
                    <p className="text-slate-500">{getSubjectLabel(a.subject)} · {a.totalQuestions} questions · Pass {a.passingPercentage}%</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="neutral">{a.createdByRole || 'org'}</Badge>
                    <Badge tone={a.status === 'published' ? 'green' : 'amber'}>{a.status}</Badge>
                    {perms.canManageOrgAssessments && (
                      a.status === 'published' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            try {
                              await assessmentsService.updateRecruiterAssessment(a._id, { status: 'inactive' });
                              toast.success(`Deactivated "${a.title}".`);
                              loadCore();
                            } catch (err) {
                              toast.error(extractErrorMessage(err, 'Unable to deactivate assessment.'));
                            }
                          }}
                        >
                          Deactivate
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            try {
                              await assessmentsService.updateRecruiterAssessment(a._id, { status: 'published' });
                              toast.success(`Published "${a.title}".`);
                              loadCore();
                            } catch (err) {
                              toast.error(extractErrorMessage(err, 'Unable to publish (check if Org Admin approval is required).'));
                            }
                          }}
                        >
                          Publish
                        </Button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
