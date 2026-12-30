import { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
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
import { formatDateTime } from '../../utils/formatters';

export function AdminAssessmentsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('assessments'); // assessments | library | custom | assignments | analytics
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [assessments, setAssessments] = useState([]);
  const [libraryQs, setLibraryQs] = useState([]);
  const [customQs, setCustomQs] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const [buildForm, setBuildForm] = useState({ title: '', subject: 'docker', difficulty: 'beginner', durationMinutes: 15, totalQuestions: 5, totalMarks: 50, passingPercentage: 70 });
  const [customForm, setCustomForm] = useState({ subject: 'docker', topic: '', difficulty: 'beginner', questionText: '', opt0: '', opt1: '', opt2: '', opt3: '', correctOptionIndex: 0, explanation: '' });
  const [assignForm, setAssignForm] = useState({ assessmentId: '', candidateId: '', deadlineAt: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'assessments') setAssessments(await assessmentsService.listOrgAssessments());
      else if (tab === 'library') setLibraryQs((await assessmentsService.listGlobalLibrary({ limit: 50 })).items);
      else if (tab === 'custom') setCustomQs((await assessmentsService.listOrgQuestions({ limit: 50 })).items);
      else if (tab === 'assignments') {
        const [asnRes, aList] = await Promise.all([
          assessmentsService.listOrgAssignments({ limit: 50 }),
          assessmentsService.listOrgAssessments(),
        ]);
        setAssignments(asnRes.items);
        setAssessments(aList);
      } else {
        setAnalytics(await assessmentsService.getOrgAnalytics());
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load organization assessment data.'));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const toggleSelect = (id) => setSelectedIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const handleCreateOrgAssessment = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await assessmentsService.createOrgAssessment({
        title: buildForm.title.trim(),
        subject: buildForm.subject,
        difficulty: buildForm.difficulty,
        durationSeconds: Number(buildForm.durationMinutes) * 60,
        totalQuestions: Number(buildForm.totalQuestions),
        totalMarks: Number(buildForm.totalMarks),
        passingPercentage: Number(buildForm.passingPercentage),
        questionIds: selectedIds,
        status: selectedIds.length >= Number(buildForm.totalQuestions) ? 'published' : 'draft',
      });
      toast.success('Organization assessment created.');
      setSelectedIds([]);
      setBuildForm((p) => ({ ...p, title: '' }));
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to create organization assessment.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomQ = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await assessmentsService.createOrgQuestion({
        subject: customForm.subject,
        topic: customForm.topic.trim(),
        difficulty: customForm.difficulty,
        questionText: customForm.questionText.trim(),
        options: [customForm.opt0, customForm.opt1, customForm.opt2, customForm.opt3].map((s) => s.trim()),
        correctOptionIndex: Number(customForm.correctOptionIndex),
        explanation: customForm.explanation.trim(),
        status: 'approved',
      });
      toast.success('Custom org question saved.');
      setCustomForm({ subject: 'docker', topic: '', difficulty: 'beginner', questionText: '', opt0: '', opt1: '', opt2: '', opt3: '', correctOptionIndex: 0, explanation: '' });
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save custom question.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await assessmentsService.assignOrgAssessment(assignForm.assessmentId, {
        candidateId: assignForm.candidateId.trim(),
        deadlineAt: new Date(assignForm.deadlineAt).toISOString(),
      });
      toast.success('Assessment assigned to applicant.');
      setAssignForm({ assessmentId: '', candidateId: '', deadlineAt: '' });
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to assign assessment (candidate must have applied to your org).'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Organization Assessment Management"
        title="Org Assessments & Question Library"
        description="Independently manage your organization's assessments, browse approved global questions (answers hidden), add custom questions, and track applicant scores."
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 w-fit">
        {[
          { id: 'assessments', label: 'Org Assessments' },
          { id: 'library', label: 'Global Library' },
          { id: 'custom', label: 'Custom Questions' },
          { id: 'assignments', label: 'Assignments' },
          { id: 'analytics', label: 'Analytics' },
        ].map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${tab === t.id ? 'bg-[#0B1020] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {selectedIds.length > 0 && (
        <Card className="border-blue-200 bg-blue-50/40">
          <CardHeader title={`Assessment Builder (${selectedIds.length} question(s) selected)`} description="Select approved global or custom org questions to bundle into a published or draft assessment." />
          <CardBody>
            <form onSubmit={handleCreateOrgAssessment} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input label="Title" required value={buildForm.title} onChange={(e) => setBuildForm((p) => ({ ...p, title: e.target.value }))} placeholder="Backend Screening Test" />
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Subject</label>
                <select value={buildForm.subject} onChange={(e) => setBuildForm((p) => ({ ...p, subject: e.target.value }))} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
                  {SUBJECT_CATALOG.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
              <Input label="Duration (min)" type="number" min="5" max="120" value={buildForm.durationMinutes} onChange={(e) => setBuildForm((p) => ({ ...p, durationMinutes: e.target.value }))} />
              <Input label="Total Questions" type="number" min="5" max="50" value={buildForm.totalQuestions} onChange={(e) => setBuildForm((p) => ({ ...p, totalQuestions: e.target.value }))} />
              <Input label="Total Marks" type="number" min="1" max="500" value={buildForm.totalMarks} onChange={(e) => setBuildForm((p) => ({ ...p, totalMarks: e.target.value }))} />
              <Input label="Passing %" type="number" min="0" max="100" value={buildForm.passingPercentage} onChange={(e) => setBuildForm((p) => ({ ...p, passingPercentage: e.target.value }))} />
              <div className="flex items-end gap-2 sm:col-span-2">
                <Button type="submit" isLoading={saving}><Plus className="h-4 w-4" />Save Assessment</Button>
                <Button type="button" variant="secondary" onClick={() => setSelectedIds([])}>Clear Selection</Button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : tab === 'assessments' ? (
        <Card>
          <CardBody className="p-0">
            {assessments.length === 0 ? (
              <div className="p-8"><EmptyState title="No organization assessments yet" description="Browse the Global Library or create custom questions, select them, and save an assessment." /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr><th className="px-4 py-3">Title</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Questions</th><th className="px-4 py-3">Duration</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {assessments.map((a) => (
                      <tr key={a._id}>
                        <td className="px-4 py-3 font-semibold text-[#0B1020]">{a.title}</td>
                        <td className="px-4 py-3">{getSubjectLabel(a.subject)}</td>
                        <td className="px-4 py-3 tabular-nums">{a.questionIds?.length || 0} / {a.totalQuestions}</td>
                        <td className="px-4 py-3 tabular-nums">{Math.round(a.durationSeconds / 60)} min</td>
                        <td className="px-4 py-3"><Badge tone={a.status === 'published' ? 'green' : a.status === 'draft' ? 'amber' : 'neutral'}>{a.status}</Badge></td>
                        <td className="px-4 py-3">
                          {a.status === 'published' ? (
                            <Button size="sm" variant="secondary" onClick={async () => { await assessmentsService.updateOrgAssessment(a._id, { status: 'inactive' }); load(); }}>Deactivate</Button>
                          ) : (
                            <Button size="sm" variant="secondary" onClick={async () => { try { await assessmentsService.updateOrgAssessment(a._id, { status: 'published' }); load(); } catch (err) { toast.error(extractErrorMessage(err)); } }}>Publish</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : tab === 'library' ? (
        <Card>
          <CardHeader title="Approved Global Question Bank (Read-Only)" description="Correct answers and explanations are hidden in library preview to maintain exam integrity." />
          <CardBody className="space-y-3">
            {libraryQs.length === 0 ? (
              <EmptyState title="No approved global questions yet" description="Questions appear here once Super Admin reviews and approves them." />
            ) : (
              libraryQs.map((q) => (
                <div key={q._id} className="rounded-xl border border-slate-200 p-4 text-xs">
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={selectedIds.includes(q._id)} onChange={() => toggleSelect(q._id)} aria-label="Select question" />
                    <Badge tone="blue">{getSubjectLabel(q.subject)}</Badge>
                    <Badge tone="neutral" className="capitalize">{q.difficulty}</Badge>
                    <span className="text-[11px] text-slate-400">{q.topic}</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#0B1020]">{q.questionText}</p>
                  <div className="mt-2 grid gap-1 sm:grid-cols-2">
                    {(q.options || []).map((opt, idx) => <div key={idx} className="rounded bg-slate-50 px-2 py-1 text-slate-600">{String.fromCharCode(65 + idx)}. {opt}</div>)}
                  </div>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      ) : tab === 'custom' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader title="Add Custom Organization Question" description="Private strictly to your organization." />
            <CardBody>
              <form onSubmit={handleCreateCustomQ} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <select value={customForm.subject} onChange={(e) => setCustomForm((p) => ({ ...p, subject: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                    {SUBJECT_CATALOG.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                  <Input placeholder="Topic" required value={customForm.topic} onChange={(e) => setCustomForm((p) => ({ ...p, topic: e.target.value }))} />
                  <select value={customForm.difficulty} onChange={(e) => setCustomForm((p) => ({ ...p, difficulty: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                    {DIFFICULTY_LEVELS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </div>
                <Input label="Question Text" required value={customForm.questionText} onChange={(e) => setCustomForm((p) => ({ ...p, questionText: e.target.value }))} />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input placeholder="Option A" required value={customForm.opt0} onChange={(e) => setCustomForm((p) => ({ ...p, opt0: e.target.value }))} />
                  <Input placeholder="Option B" required value={customForm.opt1} onChange={(e) => setCustomForm((p) => ({ ...p, opt1: e.target.value }))} />
                  <Input placeholder="Option C" required value={customForm.opt2} onChange={(e) => setCustomForm((p) => ({ ...p, opt2: e.target.value }))} />
                  <Input placeholder="Option D" required value={customForm.opt3} onChange={(e) => setCustomForm((p) => ({ ...p, opt3: e.target.value }))} />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Correct Option</label>
                    <select value={customForm.correctOptionIndex} onChange={(e) => setCustomForm((p) => ({ ...p, correctOptionIndex: Number(e.target.value) }))} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
                      <option value={0}>Option A</option><option value={1}>Option B</option><option value={2}>Option C</option><option value={3}>Option D</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2"><Input label="Explanation" required value={customForm.explanation} onChange={(e) => setCustomForm((p) => ({ ...p, explanation: e.target.value }))} /></div>
                </div>
                <Button type="submit" isLoading={saving}>Add Custom Question</Button>
              </form>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-2">
              {customQs.length === 0 ? <EmptyState title="No custom questions yet" description="Create org-specific questions above." /> : customQs.map((q) => (
                <div key={q._id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedIds.includes(q._id)} onChange={() => toggleSelect(q._id)} />
                      <Badge tone="blue">{getSubjectLabel(q.subject)}</Badge>
                      <span className="font-semibold text-[#0B1020]">{q.questionText}</span>
                    </div>
                  </div>
                  <Button size="sm" variant="dangerOutline" onClick={async () => { try { await assessmentsService.deleteOrgQuestion(q._id); load(); } catch (err) { toast.error(extractErrorMessage(err)); } }}><Trash2 className="h-3 w-3" /></Button>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      ) : tab === 'assignments' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader title="Assign Assessment to Org Applicant" description="Candidates must have an application in your organization." />
            <CardBody>
              <form onSubmit={handleAssign} className="grid gap-3 sm:grid-cols-4">
                <select required value={assignForm.assessmentId} onChange={(e) => setAssignForm((p) => ({ ...p, assessmentId: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                  <option value="">Select published assessment</option>
                  {assessments.filter((a) => a.status === 'published').map((a) => <option key={a._id} value={a._id}>{a.title}</option>)}
                </select>
                <Input required placeholder="Candidate User ID" value={assignForm.candidateId} onChange={(e) => setAssignForm((p) => ({ ...p, candidateId: e.target.value }))} />
                <Input required type="datetime-local" value={assignForm.deadlineAt} onChange={(e) => setAssignForm((p) => ({ ...p, deadlineAt: e.target.value }))} />
                <Button type="submit" isLoading={saving}>Assign</Button>
              </form>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-0">
              {assignments.length === 0 ? <div className="p-8"><EmptyState title="No assignments yet" description="Assign published assessments to your organization's applicants." /></div> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Candidate</th><th className="px-4 py-3">Assessment</th><th className="px-4 py-3">Deadline</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Score</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {assignments.map((asn) => (
                        <tr key={asn._id}>
                          <td className="px-4 py-3">{asn.candidateId?.fullName || '—'}</td>
                          <td className="px-4 py-3">{asn.assessmentId?.title || '—'}</td>
                          <td className="px-4 py-3 tabular-nums">{formatDateTime(asn.deadlineAt)}</td>
                          <td className="px-4 py-3"><Badge tone={asn.effectiveStatus === 'completed' ? 'green' : asn.effectiveStatus === 'expired' ? 'red' : 'blue'}>{asn.effectiveStatus}</Badge></td>
                          <td className="px-4 py-3 tabular-nums">{asn.attemptId?.percentage != null ? `${asn.attemptId.percentage}%` : '—'}</td>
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
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => assessmentsService.exportOrgAnalyticsCsv()}>
              <Download className="h-3.5 w-3.5" />Export Org CSV
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Assignments', value: analytics?.totalAssignments ?? 0 },
              { label: 'Completed', value: analytics?.completedAttempts ?? 0 },
              { label: 'Average Score', value: `${analytics?.averageScore ?? 0}%` },
              { label: 'Pass Rate', value: `${analytics?.passRate ?? 0}%` },
            ].map((k) => (
              <Card key={k.label}><CardBody><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k.label}</p><p className="mt-1 text-2xl font-bold text-[#0B1020] tabular-nums">{k.value}</p></CardBody></Card>
            ))}
          </div>
          <Card>
            <CardHeader title="Candidate Performance Comparison" />
            <CardBody className="p-0">
              {(analytics?.candidateComparison || []).length === 0 ? <div className="p-8"><EmptyState title="No completed attempts yet" description="Scores populate as applicants complete assigned assessments." /></div> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Candidate</th><th className="px-4 py-3">Assessment</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Grade</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.candidateComparison.map((r) => (
                        <tr key={r.attemptId}><td className="px-4 py-3 font-semibold">{r.candidateName}</td><td className="px-4 py-3">{r.assessmentTitle}</td><td className="px-4 py-3 tabular-nums">{r.percentage}%</td><td className="px-4 py-3">{r.grade}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
